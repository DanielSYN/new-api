package model

import (
	"errors"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"

	"gorm.io/gorm"
)

// DiscountCode gives a percentage off the payment amount at checkout. The
// wallet credit is unchanged. A use is reserved when a checkout order is
// created and released if that order fails or expires.
type DiscountCode struct {
	Id          int    `json:"id"`
	Code        string `json:"code" gorm:"type:varchar(64);uniqueIndex"`
	Name        string `json:"name" gorm:"type:varchar(100)"`
	Percent     int    `json:"percent"`                  // 1-99, percent off the payment amount
	MinAmount   int64  `json:"min_amount" gorm:"bigint"` // requested top-up amount, 0 = no minimum
	MaxAmount   int64  `json:"max_amount" gorm:"bigint"` // requested top-up amount, 0 = no maximum
	MaxUses     int    `json:"max_uses"`                 // 0 = unlimited
	UsedCount   int    `json:"used_count"`               // reserved + completed uses
	Status      int    `json:"status" gorm:"default:1"`
	ExpiredTime int64  `json:"expired_time" gorm:"bigint"` // 0 = never expires
	CreatedBy   int    `json:"created_by"`
	CreatedTime int64  `json:"created_time" gorm:"bigint"`
}

// DiscountCodeReservation is the snapshot taken when a checkout order reserves
// a discount code. Orders store its values so later edits only affect new
// orders.
type DiscountCodeReservation struct {
	Id      int    `json:"id"`
	Code    string `json:"code"`
	Percent int    `json:"percent"`
}

func normalizeDiscountCode(rawCode string) string {
	return strings.ToUpper(strings.TrimSpace(rawCode))
}

func checkDiscountCodeUsable(row *DiscountCode, requestedAmount int64) error {
	if row.Status != common.DiscountCodeStatusEnabled {
		return common.NewMessage("Discount code is disabled")
	}
	if row.ExpiredTime != 0 && row.ExpiredTime < common.GetTimestamp() {
		return common.NewMessage("Discount code has expired")
	}
	if row.MinAmount > 0 && requestedAmount < row.MinAmount {
		return common.NewMessage("Top-up amount is below the minimum for this discount code")
	}
	if row.MaxAmount > 0 && requestedAmount > row.MaxAmount {
		return common.NewMessage("Top-up amount exceeds the maximum for this discount code")
	}
	if row.MaxUses > 0 && row.UsedCount >= row.MaxUses {
		return common.NewMessage("Discount code usage limit reached")
	}
	if row.Percent <= 0 || row.Percent >= 100 {
		return common.NewMessage("Invalid discount code")
	}
	return nil
}

// ValidateDiscountCode checks a code for a price quote without reserving a
// use. It returns (nil, nil) for an empty code.
func ValidateDiscountCode(rawCode string, requestedAmount int64) (*DiscountCodeReservation, error) {
	code := normalizeDiscountCode(rawCode)
	if code == "" {
		return nil, nil
	}
	row := &DiscountCode{}
	if err := DB.Where("code = ?", code).First(row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, common.NewMessage("Invalid discount code")
		}
		return nil, err
	}
	if err := checkDiscountCodeUsable(row, requestedAmount); err != nil {
		return nil, err
	}
	return &DiscountCodeReservation{Id: row.Id, Code: row.Code, Percent: row.Percent}, nil
}

// ReserveDiscountCode checks a code and atomically takes one use. It returns
// (nil, nil) for an empty code and releases nothing on its own, so the caller
// must release the reservation if checkout does not complete.
func ReserveDiscountCode(rawCode string, requestedAmount int64) (*DiscountCodeReservation, error) {
	code := normalizeDiscountCode(rawCode)
	if code == "" {
		return nil, nil
	}
	now := common.GetTimestamp()
	var reservation *DiscountCodeReservation
	err := DB.Transaction(func(tx *gorm.DB) error {
		row := &DiscountCode{}
		if err := lockForUpdate(tx).Where("code = ?", code).First(row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return common.NewMessage("Invalid discount code")
			}
			return err
		}
		if err := checkDiscountCodeUsable(row, requestedAmount); err != nil {
			return err
		}
		// The predicate is repeated in the UPDATE so concurrent checkouts
		// cannot both take the last use, even without row locks (SQLite).
		result := tx.Model(&DiscountCode{}).
			Where("id = ? AND status = ? AND (expired_time = 0 OR expired_time >= ?) AND (max_uses = 0 OR used_count < max_uses)",
				row.Id, common.DiscountCodeStatusEnabled, now).
			UpdateColumn("used_count", gorm.Expr("used_count + 1"))
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return common.NewMessage("Discount code usage limit reached")
		}
		reservation = &DiscountCodeReservation{Id: row.Id, Code: row.Code, Percent: row.Percent}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return reservation, nil
}

func releaseDiscountCodeTx(tx *gorm.DB, id int) error {
	if id <= 0 {
		return nil
	}
	return tx.Unscoped().Model(&DiscountCode{}).
		Where("id = ? AND used_count > 0", id).
		UpdateColumn("used_count", gorm.Expr("used_count - 1")).Error
}

// ReleaseDiscountCode returns one reserved use to the code.
func ReleaseDiscountCode(id int) error {
	return releaseDiscountCodeTx(DB, id)
}

func GetAllDiscountCodes(startIdx int, num int) (codes []*DiscountCode, total int64, err error) {
	tx := DB.Begin()
	if tx.Error != nil {
		return nil, 0, tx.Error
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()
	if err = tx.Model(&DiscountCode{}).Count(&total).Error; err != nil {
		tx.Rollback()
		return nil, 0, err
	}
	if err = tx.Order("id desc").Limit(num).Offset(startIdx).Find(&codes).Error; err != nil {
		tx.Rollback()
		return nil, 0, err
	}
	if err = tx.Commit().Error; err != nil {
		return nil, 0, err
	}
	return codes, total, nil
}

func SearchDiscountCodes(keyword string, status string, startIdx int, num int) (codes []*DiscountCode, total int64, err error) {
	tx := DB.Begin()
	if tx.Error != nil {
		return nil, 0, tx.Error
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	query := tx.Model(&DiscountCode{})
	if keyword != "" {
		if id, idErr := strconv.Atoi(keyword); idErr == nil {
			query = query.Where("id = ? OR code LIKE ? OR name LIKE ?", id, strings.ToUpper(keyword)+"%", keyword+"%")
		} else {
			query = query.Where("code LIKE ? OR name LIKE ?", strings.ToUpper(keyword)+"%", keyword+"%")
		}
	}
	if status != "" {
		now := common.GetTimestamp()
		switch status {
		case "expired":
			query = query.Where("status = ? AND expired_time != 0 AND expired_time < ?", common.DiscountCodeStatusEnabled, now)
		case strconv.Itoa(common.DiscountCodeStatusEnabled):
			query = query.Where("status = ? AND (expired_time = 0 OR expired_time >= ?)", common.DiscountCodeStatusEnabled, now)
		case strconv.Itoa(common.DiscountCodeStatusDisabled):
			query = query.Where("status = ?", common.DiscountCodeStatusDisabled)
		}
	}
	if err = query.Count(&total).Error; err != nil {
		tx.Rollback()
		return nil, 0, err
	}
	if err = query.Order("id desc").Limit(num).Offset(startIdx).Find(&codes).Error; err != nil {
		tx.Rollback()
		return nil, 0, err
	}
	if err = tx.Commit().Error; err != nil {
		return nil, 0, err
	}
	return codes, total, nil
}

func GetDiscountCodeById(id int) (*DiscountCode, error) {
	if id == 0 {
		return nil, common.NewMessage("ID is empty")
	}
	row := &DiscountCode{Id: id}
	if err := DB.First(row, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return row, nil
}

func (code *DiscountCode) Insert() error {
	code.Code = normalizeDiscountCode(code.Code)
	return DB.Create(code).Error
}

func (code *DiscountCode) Update() error {
	code.Code = normalizeDiscountCode(code.Code)
	return DB.Model(code).
		Select("code", "name", "percent", "min_amount", "max_amount", "max_uses", "status", "expired_time").
		Updates(code).Error
}

func (code *DiscountCode) UpdateStatus() error {
	return DB.Model(code).Select("status").Updates(code).Error
}

func (code *DiscountCode) Delete() error {
	return DB.Delete(code).Error
}

func IsDiscountCodeDuplicated(id int, rawCode string) (bool, error) {
	var count int64
	err := DB.Model(&DiscountCode{}).
		Where("code = ? AND id <> ?", normalizeDiscountCode(rawCode), id).
		Count(&count).Error
	return count > 0, err
}

func DeleteDiscountCodeById(id int) error {
	if id == 0 {
		return common.NewMessage("ID is empty")
	}
	row, err := GetDiscountCodeById(id)
	if err != nil {
		return err
	}
	return row.Delete()
}
