package model

import (
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func setupDiscountCodeTestDB(t *testing.T) {
	t.Helper()
	truncateTables(t)
	require.NoError(t, DB.AutoMigrate(&DiscountCode{}))
	require.NoError(t, DB.Session(&gorm.Session{AllowGlobalUpdate: true}).Unscoped().Delete(&DiscountCode{}).Error)
	t.Cleanup(func() {
		require.NoError(t, DB.Session(&gorm.Session{AllowGlobalUpdate: true}).Unscoped().Delete(&DiscountCode{}).Error)
	})
}

func TestValidateDiscountCode(t *testing.T) {
	setupDiscountCodeTestDB(t)
	now := common.GetTimestamp()
	codes := []*DiscountCode{
		{Code: "save20", Name: "Save 20", Percent: 20, MinAmount: 100, MaxAmount: 1000, MaxUses: 2, Status: common.DiscountCodeStatusEnabled},
		{Code: "DISABLED", Percent: 10, Status: common.DiscountCodeStatusDisabled},
		{Code: "EXPIRED", Percent: 10, ExpiredTime: now - 1, Status: common.DiscountCodeStatusEnabled},
		{Code: "USEDUP", Percent: 10, MaxUses: 1, UsedCount: 1, Status: common.DiscountCodeStatusEnabled},
		{Code: "BADPERCENT", Percent: 100, Status: common.DiscountCodeStatusEnabled},
	}
	for _, code := range codes {
		require.NoError(t, code.Insert())
	}

	preview, err := ValidateDiscountCode("", 100)
	require.NoError(t, err)
	assert.Nil(t, preview)

	preview, err = ValidateDiscountCode("  save20 ", 500)
	require.NoError(t, err)
	require.NotNil(t, preview)
	assert.Equal(t, "SAVE20", preview.Code)
	assert.Equal(t, 20, preview.Percent)

	tests := []struct {
		name   string
		code   string
		amount int64
		want   string
	}{
		{name: "unknown", code: "MISSING", amount: 500, want: "Invalid discount code"},
		{name: "disabled", code: "DISABLED", amount: 500, want: "Discount code is disabled"},
		{name: "expired", code: "EXPIRED", amount: 500, want: "Discount code has expired"},
		{name: "below minimum", code: "SAVE20", amount: 99, want: "Top-up amount is below the minimum for this discount code"},
		{name: "above maximum", code: "SAVE20", amount: 1001, want: "Top-up amount exceeds the maximum for this discount code"},
		{name: "uses exhausted", code: "USEDUP", amount: 500, want: "Discount code usage limit reached"},
		{name: "invalid percent", code: "BADPERCENT", amount: 500, want: "Invalid discount code"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			preview, err := ValidateDiscountCode(tc.code, tc.amount)
			require.EqualError(t, err, tc.want)
			assert.Nil(t, preview)
		})
	}

	// Validation is a quote only and never consumes a use.
	row, err := GetDiscountCodeById(codes[0].Id)
	require.NoError(t, err)
	assert.Zero(t, row.UsedCount)
}

func TestReserveAndReleaseDiscountCode(t *testing.T) {
	setupDiscountCodeTestDB(t)
	code := &DiscountCode{Code: "LIMIT2", Percent: 25, MaxUses: 2, Status: common.DiscountCodeStatusEnabled}
	require.NoError(t, code.Insert())

	first, err := ReserveDiscountCode("limit2", 10)
	require.NoError(t, err)
	require.NotNil(t, first)
	second, err := ReserveDiscountCode("LIMIT2", 10)
	require.NoError(t, err)
	require.NotNil(t, second)

	row, err := GetDiscountCodeById(code.Id)
	require.NoError(t, err)
	assert.Equal(t, 2, row.UsedCount)

	third, err := ReserveDiscountCode("LIMIT2", 10)
	require.EqualError(t, err, "Discount code usage limit reached")
	assert.Nil(t, third)

	require.NoError(t, ReleaseDiscountCode(code.Id))
	row, err = GetDiscountCodeById(code.Id)
	require.NoError(t, err)
	assert.Equal(t, 1, row.UsedCount)

	third, err = ReserveDiscountCode("LIMIT2", 10)
	require.NoError(t, err)
	require.NotNil(t, third)
	row, err = GetDiscountCodeById(code.Id)
	require.NoError(t, err)
	assert.Equal(t, 2, row.UsedCount)

	// Releasing more times than reserved never drops below zero.
	require.NoError(t, ReleaseDiscountCode(code.Id))
	require.NoError(t, ReleaseDiscountCode(code.Id))
	require.NoError(t, ReleaseDiscountCode(code.Id))
	row, err = GetDiscountCodeById(code.Id)
	require.NoError(t, err)
	assert.Zero(t, row.UsedCount)
}

func TestTopUpStatusReleasesDiscountCodeOnce(t *testing.T) {
	setupDiscountCodeTestDB(t)
	code := &DiscountCode{Code: "ORDERS", Percent: 15, MaxUses: 10, Status: common.DiscountCodeStatusEnabled}
	require.NoError(t, code.Insert())
	usedCount := func() int {
		row, err := GetDiscountCodeById(code.Id)
		require.NoError(t, err)
		return row.UsedCount
	}
	reserveOrder := func(tradeNo string) TopUp {
		reservation, err := ReserveDiscountCode(code.Code, 100)
		require.NoError(t, err)
		require.NotNil(t, reservation)
		order := TopUp{
			UserId:          1,
			TradeNo:         tradeNo,
			Money:           10,
			PaymentProvider: PaymentProviderEpay,
			PaymentMethod:   "alipay",
			DiscountCodeId:  reservation.Id,
			DiscountCode:    reservation.Code,
			DiscountPercent: reservation.Percent,
			Status:          common.TopUpStatusPending,
		}
		require.NoError(t, DB.Create(&order).Error)
		return order
	}

	failed := reserveOrder("DISC-FAIL")
	assert.Equal(t, 1, usedCount())
	require.NoError(t, failed.MarkFailed())
	assert.Equal(t, 0, usedCount())
	require.NoError(t, failed.MarkFailed())
	assert.Equal(t, 0, usedCount())

	expired := reserveOrder("DISC-EXPIRED")
	assert.Equal(t, 1, usedCount())
	require.NoError(t, UpdatePendingTopUpStatus(expired.TradeNo, PaymentProviderEpay, common.TopUpStatusExpired))
	assert.Equal(t, 0, usedCount())
	require.ErrorIs(t, UpdatePendingTopUpStatus(expired.TradeNo, PaymentProviderEpay, common.TopUpStatusFailed), ErrTopUpStatusInvalid)
	assert.Equal(t, 0, usedCount())

	success := reserveOrder("DISC-SUCCESS")
	assert.Equal(t, 1, usedCount())
	require.NoError(t, UpdatePendingTopUpStatus(success.TradeNo, PaymentProviderEpay, common.TopUpStatusSuccess))
	assert.Equal(t, 1, usedCount())
	require.NoError(t, success.MarkFailed())
	assert.Equal(t, 1, usedCount())
}

func TestSearchDiscountCodesFiltersAndPaginates(t *testing.T) {
	setupDiscountCodeTestDB(t)
	now := common.GetTimestamp()
	codes := []*DiscountCode{
		{Code: "ALPHAACTIVE", Name: "alpha-active", Percent: 10, Status: common.DiscountCodeStatusEnabled},
		{Code: "ALPHAFUTURE", Name: "alpha-future", Percent: 10, ExpiredTime: now + 3600, Status: common.DiscountCodeStatusEnabled},
		{Code: "ALPHAEXPIRED", Name: "alpha-expired", Percent: 10, ExpiredTime: now - 10, Status: common.DiscountCodeStatusEnabled},
		{Code: "BETADISABLED", Name: "beta-disabled", Percent: 10, Status: common.DiscountCodeStatusDisabled},
	}
	for _, code := range codes {
		require.NoError(t, code.Insert())
	}

	tests := []struct {
		name      string
		keyword   string
		status    string
		startIdx  int
		num       int
		wantTotal int64
		wantCodes []string
	}{
		{name: "no filters returns all rows", num: 10, wantTotal: 4, wantCodes: []string{"BETADISABLED", "ALPHAEXPIRED", "ALPHAFUTURE", "ALPHAACTIVE"}},
		{name: "keyword filters by code prefix", keyword: "alpha", num: 10, wantTotal: 3, wantCodes: []string{"ALPHAEXPIRED", "ALPHAFUTURE", "ALPHAACTIVE"}},
		{name: "enabled status excludes expired rows", status: "1", num: 10, wantTotal: 2, wantCodes: []string{"ALPHAFUTURE", "ALPHAACTIVE"}},
		{name: "expired status", status: "expired", num: 10, wantTotal: 1, wantCodes: []string{"ALPHAEXPIRED"}},
		{name: "disabled status", status: "2", num: 10, wantTotal: 1, wantCodes: []string{"BETADISABLED"}},
		{name: "pagination keeps unpaged total", startIdx: 1, num: 2, wantTotal: 4, wantCodes: []string{"ALPHAEXPIRED", "ALPHAFUTURE"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			rows, total, err := SearchDiscountCodes(tc.keyword, tc.status, tc.startIdx, tc.num)
			require.NoError(t, err)
			assert.Equal(t, tc.wantTotal, total)
			got := make([]string, 0, len(rows))
			for _, row := range rows {
				got = append(got, row.Code)
			}
			assert.Equal(t, tc.wantCodes, got)
		})
	}
}

func TestDiscountCodeCRUD(t *testing.T) {
	setupDiscountCodeTestDB(t)
	code := &DiscountCode{Code: " crud10 ", Name: "Crud", Percent: 10, Status: common.DiscountCodeStatusEnabled, CreatedTime: common.GetTimestamp()}
	require.NoError(t, code.Insert())
	assert.Equal(t, "CRUD10", code.Code)

	duplicated, err := IsDiscountCodeDuplicated(0, "crud10")
	require.NoError(t, err)
	assert.True(t, duplicated)
	duplicated, err = IsDiscountCodeDuplicated(code.Id, "CRUD10")
	require.NoError(t, err)
	assert.False(t, duplicated)

	code.Name = "Updated"
	code.Percent = 30
	code.MaxUses = 5
	code.Status = common.DiscountCodeStatusDisabled
	require.NoError(t, code.Update())
	reloaded, err := GetDiscountCodeById(code.Id)
	require.NoError(t, err)
	assert.Equal(t, "Updated", reloaded.Name)
	assert.Equal(t, 30, reloaded.Percent)
	assert.Equal(t, 5, reloaded.MaxUses)
	assert.Equal(t, common.DiscountCodeStatusDisabled, reloaded.Status)

	reloaded.Status = common.DiscountCodeStatusEnabled
	require.NoError(t, reloaded.UpdateStatus())
	reloaded, err = GetDiscountCodeById(code.Id)
	require.NoError(t, err)
	assert.Equal(t, common.DiscountCodeStatusEnabled, reloaded.Status)

	require.NoError(t, DeleteDiscountCodeById(code.Id))
	_, err = GetDiscountCodeById(code.Id)
	require.ErrorIs(t, err, gorm.ErrRecordNotFound)
}
