import { Page, Locator, Download } from '@playwright/test';
import * as fs from 'fs';
import { BasePage } from './BasePage';
import { DummyPaymentData, parseCurrencyAmount } from '../utils/testData';

export interface InvoiceEvidence {
  suggestedFilename: string;
  savedPath: string;
  sizeBytes: number;
  textPreview: string;
}

/**
 * CheckoutPage encapsulates locators and interactions for the Checkout,
 * Address Verification, Order Review, Simulated Payment, and Invoice Download
 * workflow on https://automationexercise.com.
 */
export class CheckoutPage extends BasePage {
  // Guest checkout modal on /view_cart
  readonly checkoutModal: Locator;
  readonly checkoutModalLoginLink: Locator;

  // Address details on /checkout
  readonly deliveryAddressBox: Locator;
  readonly billingAddressBox: Locator;

  // Order review table & submission on /checkout
  readonly orderReviewRows: Locator;
  readonly orderTotalPriceCell: Locator;
  readonly orderCommentTextarea: Locator;
  readonly placeOrderButton: Locator;

  // Payment form on /payment
  readonly nameOnCardInput: Locator;
  readonly cardNumberInput: Locator;
  readonly cvcInput: Locator;
  readonly expiryMonthInput: Locator;
  readonly expiryYearInput: Locator;
  readonly payAndConfirmButton: Locator;

  // Confirmation & invoice on /payment_done/*
  readonly orderPlacedHeading: Locator;
  readonly orderConfirmationMessage: Locator;
  readonly downloadInvoiceButton: Locator;
  readonly continueButton: Locator;

  constructor(page: Page) {
    super(page);

    this.checkoutModal = page.locator('#checkoutModal');
    this.checkoutModalLoginLink = page.locator('#checkoutModal a[href="/login"]');

    this.deliveryAddressBox = page.locator('#address_delivery');
    this.billingAddressBox = page.locator('#address_invoice');

    this.orderReviewRows = page.locator('#cart_info tbody tr[id^="product-"]');
    this.orderTotalPriceCell = page.locator('#cart_info tbody tr').last().locator('.cart_total_price');
    this.orderCommentTextarea = page.locator('textarea[name="message"]');
    this.placeOrderButton = page.locator('a[href="/payment"]');

    this.nameOnCardInput = page.locator('[data-qa="name-on-card"]');
    this.cardNumberInput = page.locator('[data-qa="card-number"]');
    this.cvcInput = page.locator('[data-qa="cvc"]');
    this.expiryMonthInput = page.locator('[data-qa="expiry-month"]');
    this.expiryYearInput = page.locator('[data-qa="expiry-year"]');
    this.payAndConfirmButton = page.locator('[data-qa="pay-button"]');

    this.orderPlacedHeading = page.locator('[data-qa="order-placed"]');
    this.orderConfirmationMessage = page.getByText(/Congratulations! Your order has been confirmed!/i);
    this.downloadInvoiceButton = page.locator('a[href*="/download_invoice/"]');
    this.continueButton = page.locator('[data-qa="continue-button"]');
  }

  /**
   * Read normalized text lines from the delivery address card.
   */
  async getDeliveryAddressText(): Promise<string> {
    return (await this.deliveryAddressBox.innerText()).replace(/\s+/g, ' ').trim();
  }

  /**
   * Read normalized text lines from the billing address card.
   */
  async getBillingAddressText(): Promise<string> {
    return (await this.billingAddressBox.innerText()).replace(/\s+/g, ' ').trim();
  }

  /**
   * Parse the overall order grand total displayed on the /checkout review table.
   */
  async getOrderGrandTotal(): Promise<number> {
    const text = (await this.orderTotalPriceCell.innerText()).trim();
    return parseCurrencyAmount(text);
  }

  /**
   * Enter an order comment and proceed to the /payment page.
   */
  async submitOrderReview(comment: string): Promise<void> {
    await this.orderCommentTextarea.scrollIntoViewIfNeeded();
    await this.orderCommentTextarea.fill(comment);
    await this.placeOrderButton.click();
    await this.page.waitForURL('**/payment');
  }

  /**
   * Fill strictly invented dummy payment details and submit the simulated payment form.
   */
  async submitDummyPayment(payment: DummyPaymentData): Promise<void> {
    await this.nameOnCardInput.fill(payment.nameOnCard);
    await this.cardNumberInput.fill(payment.cardNumber);
    await this.cvcInput.fill(payment.cvc);
    await this.expiryMonthInput.fill(payment.expiryMonth);
    await this.expiryYearInput.fill(payment.expiryYear);
    await this.payAndConfirmButton.click();
  }

  /**
   * Click 'Download Invoice', capture the Playwright download event, save to a safe output path,
   * and return file size and text preview for assertion.
   */
  async downloadAndInspectInvoice(targetPath: string): Promise<InvoiceEvidence> {
    const downloadPromise: Promise<Download> = this.page.waitForEvent('download');
    await this.downloadInvoiceButton.click();
    const download = await downloadPromise;

    await download.saveAs(targetPath);
    const stats = fs.statSync(targetPath);
    const textPreview = fs.readFileSync(targetPath, 'utf8').trim();

    return {
      suggestedFilename: download.suggestedFilename(),
      savedPath: targetPath,
      sizeBytes: stats.size,
      textPreview,
    };
  }
}
