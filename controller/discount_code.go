package controller

import (
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/gin-gonic/gin"
)

func GetAllDiscountCodes(c *gin.Context) {
	pageInfo := common.GetPageQuery(c)
	codes, total, err := model.GetAllDiscountCodes(pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(codes)
	common.ApiSuccess(c, pageInfo)
}

func SearchDiscountCodes(c *gin.Context) {
	pageInfo := common.GetPageQuery(c)
	codes, total, err := model.SearchDiscountCodes(c.Query("keyword"), c.Query("status"), pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(codes)
	common.ApiSuccess(c, pageInfo)
}

func GetDiscountCode(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiError(c, err)
		return
	}
	code, err := model.GetDiscountCodeById(id)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, code)
}

var discountCodePattern = regexp.MustCompile(`^[A-Z0-9_-]+$`)

func validateDiscountCodeFields(code *model.DiscountCode, id int) error {
	code.Code = strings.ToUpper(strings.TrimSpace(code.Code))
	if code.Code == "" || utf8.RuneCountInString(code.Code) > 64 || !discountCodePattern.MatchString(code.Code) {
		return common.NewMessage("Discount code must be 1-64 characters and use only letters, numbers, hyphens, and underscores")
	}
	code.Name = strings.TrimSpace(code.Name)
	if utf8.RuneCountInString(code.Name) > 100 {
		return common.NewMessage("Discount code name cannot exceed 100 characters")
	}
	if code.Percent < 1 || code.Percent > 99 {
		return common.NewMessage("Discount percent must be between 1 and 99")
	}
	if code.MinAmount < 0 {
		return common.NewMessage("Discount code minimum amount cannot be negative")
	}
	if code.MaxAmount < 0 {
		return common.NewMessage("Discount code maximum amount cannot be negative")
	}
	if code.MaxAmount > 0 && code.MinAmount > code.MaxAmount {
		return common.NewMessage("Discount code maximum amount must be greater than or equal to the minimum amount")
	}
	if code.MaxUses < 0 {
		return common.NewMessage("Discount code maximum uses cannot be negative")
	}
	if err := validateExpiredTime(code.ExpiredTime); err != nil {
		return err
	}
	duplicated, err := model.IsDiscountCodeDuplicated(id, code.Code)
	if err != nil {
		return err
	}
	if duplicated {
		return common.NewMessage("Discount code already exists")
	}
	return nil
}

func AddDiscountCode(c *gin.Context) {
	if !operation_setting.IsPaymentComplianceConfirmed() {
		common.ApiErrorT(c, "Payment, redemption, subscription, and invitation reward features are disabled. The administrator must confirm compliance terms before enabling them.")
		return
	}

	code := model.DiscountCode{}
	if err := c.ShouldBindJSON(&code); err != nil {
		common.ApiError(c, err)
		return
	}
	if err := validateDiscountCodeFields(&code, 0); err != nil {
		common.ApiError(c, err)
		return
	}
	code.Id = 0
	code.Status = common.DiscountCodeStatusEnabled
	code.UsedCount = 0
	code.CreatedBy = c.GetInt("id")
	code.CreatedTime = common.GetTimestamp()
	if err := code.Insert(); err != nil {
		common.ApiError(c, err)
		return
	}
	recordManageAudit(c, "discount_code.create", map[string]any{
		"id":      code.Id,
		"code":    code.Code,
		"percent": code.Percent,
	})
	common.ApiSuccess(c, code)
}

func UpdateDiscountCode(c *gin.Context) {
	statusOnly := c.Query("status_only")
	input := model.DiscountCode{}
	if err := c.ShouldBindJSON(&input); err != nil {
		common.ApiError(c, err)
		return
	}
	code, err := model.GetDiscountCodeById(input.Id)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if statusOnly != "" {
		if input.Status != common.DiscountCodeStatusEnabled && input.Status != common.DiscountCodeStatusDisabled {
			common.ApiErrorT(c, "Invalid discount code status")
			return
		}
		code.Status = input.Status
		if err := code.UpdateStatus(); err != nil {
			common.ApiError(c, err)
			return
		}
		recordManageAudit(c, "discount_code.status", map[string]any{
			"id":     code.Id,
			"code":   code.Code,
			"status": code.Status,
		})
		common.ApiSuccess(c, code)
		return
	}

	code.Code = input.Code
	code.Name = input.Name
	code.Percent = input.Percent
	code.MinAmount = input.MinAmount
	code.MaxAmount = input.MaxAmount
	code.MaxUses = input.MaxUses
	code.ExpiredTime = input.ExpiredTime
	code.Status = input.Status
	if code.Status == 0 {
		code.Status = common.DiscountCodeStatusEnabled
	}
	if code.Status != common.DiscountCodeStatusEnabled && code.Status != common.DiscountCodeStatusDisabled {
		common.ApiErrorT(c, "Invalid discount code status")
		return
	}
	if err := validateDiscountCodeFields(code, code.Id); err != nil {
		common.ApiError(c, err)
		return
	}
	if err := code.Update(); err != nil {
		common.ApiError(c, err)
		return
	}
	recordManageAudit(c, "discount_code.update", map[string]any{
		"id":      code.Id,
		"code":    code.Code,
		"percent": code.Percent,
	})
	common.ApiSuccess(c, code)
}

func DeleteDiscountCode(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if err := model.DeleteDiscountCodeById(id); err != nil {
		common.ApiError(c, err)
		return
	}
	recordManageAudit(c, "discount_code.delete", map[string]any{"id": id})
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
	})
}
