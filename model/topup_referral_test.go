package model

import (
	"fmt"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func enablePaymentComplianceForReferralTest(t *testing.T) {
	t.Helper()
	setting := operation_setting.GetPaymentSetting()
	oldConfirmed := setting.ComplianceConfirmed
	oldVersion := setting.ComplianceTermsVersion
	setting.ComplianceConfirmed = true
	setting.ComplianceTermsVersion = operation_setting.CurrentComplianceTermsVersion
	t.Cleanup(func() {
		setting.ComplianceConfirmed = oldConfirmed
		setting.ComplianceTermsVersion = oldVersion
	})
}

func insertUserForReferralTest(t *testing.T, id int, inviterId int) *User {
	t.Helper()
	user := &User{
		Id:        id,
		Username:  fmt.Sprintf("referral_user_%d", id),
		AffCode:   fmt.Sprintf("AFF%d", id),
		Status:    common.UserStatusEnabled,
		InviterId: inviterId,
	}
	require.NoError(t, DB.Create(user).Error)
	return user
}

func getAffiliateQuotaForReferralTest(t *testing.T, id int) (int, int) {
	t.Helper()
	var user User
	require.NoError(t, DB.First(&user, "id = ?", id).Error)
	return user.AffQuota, user.AffHistoryQuota
}

func TestRechargeEpayCreditsReferralRewardExactlyOnce(t *testing.T) {
	truncateTables(t)
	enablePaymentComplianceForReferralTest(t)

	oldQuotaPerUnit := common.QuotaPerUnit
	common.QuotaPerUnit = 500000
	t.Cleanup(func() { common.QuotaPerUnit = oldQuotaPerUnit })

	insertUserForReferralTest(t, 600, 0)
	invitee := insertUserForReferralTest(t, 601, 600)
	order := createEpayTestOrder(t, invitee.Id, "EPAYREFERRALONCE", PaymentProviderEpay, common.TopUpStatusPending)

	alreadyDone, err := RechargeEpay(order.TradeNo, "alipay", "127.0.0.1")
	require.NoError(t, err)
	assert.False(t, alreadyDone)

	assert.Equal(t, 2*500000, getUserQuotaForPaymentGuardTest(t, invitee.Id))
	affQuota, affHistory := getAffiliateQuotaForReferralTest(t, 600)
	assert.Equal(t, 100000, affQuota)
	assert.Equal(t, 100000, affHistory)

	alreadyDone, err = RechargeEpay(order.TradeNo, "alipay", "127.0.0.1")
	require.NoError(t, err)
	assert.True(t, alreadyDone)

	affQuota, affHistory = getAffiliateQuotaForReferralTest(t, 600)
	assert.Equal(t, 100000, affQuota)
	assert.Equal(t, 100000, affHistory)
}

func TestRechargeWaffoPancakeCreditsReferralReward(t *testing.T) {
	truncateTables(t)
	enablePaymentComplianceForReferralTest(t)

	oldQuotaPerUnit := common.QuotaPerUnit
	common.QuotaPerUnit = 500000
	t.Cleanup(func() { common.QuotaPerUnit = oldQuotaPerUnit })

	insertUserForReferralTest(t, 610, 0)
	invitee := insertUserForReferralTest(t, 611, 610)
	order := createEpayTestOrder(t, invitee.Id, "WAFFOPANCAKEREFERRAL", PaymentProviderWaffoPancake, common.TopUpStatusPending)

	require.NoError(t, RechargeWaffoPancake(order.TradeNo))

	assert.Equal(t, 2*500000, getUserQuotaForPaymentGuardTest(t, invitee.Id))
	affQuota, affHistory := getAffiliateQuotaForReferralTest(t, 610)
	assert.Equal(t, 100000, affQuota)
	assert.Equal(t, 100000, affHistory)

	require.NoError(t, RechargeWaffoPancake(order.TradeNo))
	affQuota, affHistory = getAffiliateQuotaForReferralTest(t, 610)
	assert.Equal(t, 100000, affQuota)
	assert.Equal(t, 100000, affHistory)
}

func TestRechargeEpayReferralRewardSkipsWhenComplianceOrInviterMissing(t *testing.T) {
	truncateTables(t)

	oldQuotaPerUnit := common.QuotaPerUnit
	common.QuotaPerUnit = 500000
	t.Cleanup(func() { common.QuotaPerUnit = oldQuotaPerUnit })

	setting := operation_setting.GetPaymentSetting()
	oldConfirmed := setting.ComplianceConfirmed
	oldVersion := setting.ComplianceTermsVersion
	setting.ComplianceConfirmed = false
	setting.ComplianceTermsVersion = ""
	t.Cleanup(func() {
		setting.ComplianceConfirmed = oldConfirmed
		setting.ComplianceTermsVersion = oldVersion
	})

	insertUserForReferralTest(t, 620, 0)
	inviteeWithoutInviter := insertUserForReferralTest(t, 621, 0)
	inviteeWithInviter := insertUserForReferralTest(t, 622, 620)

	order1 := createEpayTestOrder(t, inviteeWithInviter.Id, "EPAYREFERRALNOCOMPLIANCE", PaymentProviderEpay, common.TopUpStatusPending)
	_, err := RechargeEpay(order1.TradeNo, "alipay", "127.0.0.1")
	require.NoError(t, err)
	affQuota, affHistory := getAffiliateQuotaForReferralTest(t, 620)
	assert.Zero(t, affQuota)
	assert.Zero(t, affHistory)

	enablePaymentComplianceForReferralTest(t)
	order2 := createEpayTestOrder(t, inviteeWithoutInviter.Id, "EPAYREFERRALNOINVITER", PaymentProviderEpay, common.TopUpStatusPending)
	_, err = RechargeEpay(order2.TradeNo, "alipay", "127.0.0.1")
	require.NoError(t, err)
	assert.Equal(t, 2*500000, getUserQuotaForPaymentGuardTest(t, inviteeWithoutInviter.Id))
}

func TestCreditReferralTopUpRewardFloorsAndIgnoresMissingInviter(t *testing.T) {
	truncateTables(t)
	enablePaymentComplianceForReferralTest(t)

	insertUserForReferralTest(t, 630, 0)
	invitee := insertUserForReferralTest(t, 631, 630)
	orphan := insertUserForReferralTest(t, 632, 99999)

	var inviterId, reward int
	err := DB.Transaction(func(tx *gorm.DB) error {
		var err error
		inviterId, reward, err = creditReferralTopUpReward(tx, invitee.Id, 15)
		return err
	})
	require.NoError(t, err)
	assert.Equal(t, 630, inviterId)
	assert.Equal(t, 1, reward)

	var got User
	require.NoError(t, DB.First(&got, "id = ?", 630).Error)
	assert.Equal(t, 1, got.AffQuota)
	assert.Equal(t, 1, got.AffHistoryQuota)

	err = DB.Transaction(func(tx *gorm.DB) error {
		var err error
		inviterId, reward, err = creditReferralTopUpReward(tx, orphan.Id, 1000000)
		return err
	})
	require.NoError(t, err)
	assert.Zero(t, inviterId)
	assert.Zero(t, reward)
}
