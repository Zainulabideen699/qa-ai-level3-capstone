import { Page, Locator } from '@playwright/test';
import { BasePage } from './BasePage';
import { UserAccountData } from '../utils/testData';

/**
 * LoginPage encapsulates locators and interactions for the Signup / Login page
 * at https://automationexercise.com/login and the full registration form at /signup.
 */
export class LoginPage extends BasePage {
  // Login section locators
  readonly loginFormHeading: Locator;
  readonly loginEmailInput: Locator;
  readonly loginPasswordInput: Locator;
  readonly loginButton: Locator;
  readonly loginErrorMessage: Locator;

  // New User Signup section locators
  readonly signupFormHeading: Locator;
  readonly signupNameInput: Locator;
  readonly signupEmailInput: Locator;
  readonly signupButton: Locator;
  readonly signupErrorMessage: Locator;

  // Full Account Registration (/signup) locators
  readonly accountInfoHeading: Locator;
  readonly titleMrRadio: Locator;
  readonly titleMrsRadio: Locator;
  readonly signupPasswordInput: Locator;
  readonly daysSelect: Locator;
  readonly monthsSelect: Locator;
  readonly yearsSelect: Locator;
  readonly newsletterCheckbox: Locator;
  readonly optinCheckbox: Locator;
  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly companyInput: Locator;
  readonly address1Input: Locator;
  readonly address2Input: Locator;
  readonly countrySelect: Locator;
  readonly stateInput: Locator;
  readonly cityInput: Locator;
  readonly zipcodeInput: Locator;
  readonly mobileNumberInput: Locator;
  readonly createAccountButton: Locator;

  // Account lifecycle confirmation locators
  readonly accountCreatedHeading: Locator;
  readonly accountDeletedHeading: Locator;
  readonly continueButton: Locator;

  constructor(page: Page) {
    super(page);

    // Login elements using data-qa attributes and scoped text locators
    this.loginFormHeading = page.getByRole('heading', { name: 'Login to your account' });
    this.loginEmailInput = page.locator('[data-qa="login-email"]');
    this.loginPasswordInput = page.locator('[data-qa="login-password"]');
    this.loginButton = page.locator('[data-qa="login-button"]');
    this.loginErrorMessage = page.locator('form[action*="/login"]').locator('p').filter({ hasText: /incorrect/i });

    // Signup elements using data-qa attributes and scoped text locators
    this.signupFormHeading = page.getByRole('heading', { name: 'New User Signup!' });
    this.signupNameInput = page.locator('[data-qa="signup-name"]');
    this.signupEmailInput = page.locator('[data-qa="signup-email"]');
    this.signupButton = page.locator('[data-qa="signup-button"]');
    this.signupErrorMessage = page.locator('form[action*="/signup"]').locator('p').filter({ hasText: /already exist/i });

    // Registration form elements
    this.accountInfoHeading = page.getByRole('heading', { name: /Enter Account Information/i });
    this.titleMrRadio = page.locator('#id_gender1');
    this.titleMrsRadio = page.locator('#id_gender2');
    this.signupPasswordInput = page.locator('[data-qa="password"]');
    this.daysSelect = page.locator('[data-qa="days"]');
    this.monthsSelect = page.locator('[data-qa="months"]');
    this.yearsSelect = page.locator('[data-qa="years"]');
    this.newsletterCheckbox = page.locator('#newsletter');
    this.optinCheckbox = page.locator('#optin');
    this.firstNameInput = page.locator('[data-qa="first_name"]');
    this.lastNameInput = page.locator('[data-qa="last_name"]');
    this.companyInput = page.locator('[data-qa="company"]');
    this.address1Input = page.locator('[data-qa="address"]');
    this.address2Input = page.locator('[data-qa="address2"]');
    this.countrySelect = page.locator('[data-qa="country"]');
    this.stateInput = page.locator('[data-qa="state"]');
    this.cityInput = page.locator('[data-qa="city"]');
    this.zipcodeInput = page.locator('[data-qa="zipcode"]');
    this.mobileNumberInput = page.locator('[data-qa="mobile_number"]');
    this.createAccountButton = page.locator('[data-qa="create-account"]');

    // Lifecycle confirmation elements
    this.accountCreatedHeading = page.locator('[data-qa="account-created"]');
    this.accountDeletedHeading = page.locator('[data-qa="account-deleted"]');
    this.continueButton = page.locator('[data-qa="continue-button"]');
  }

  /**
   * Navigate directly to the login page.
   */
  async goto(): Promise<void> {
    await this.navigate('/login');
  }

  /**
   * Submit credentials into the login form.
   */
  async login(email: string, password: string): Promise<void> {
    await this.loginEmailInput.fill(email);
    await this.loginPasswordInput.fill(password);
    await this.loginButton.click();
  }

  /**
   * Submit name and email into the signup form.
   */
  async signup(name: string, email: string): Promise<void> {
    await this.signupNameInput.fill(name);
    await this.signupEmailInput.fill(email);
    await this.signupButton.click();
  }

  /**
   * Complete the full registration form on /signup using typed UserAccountData.
   */
  async completeRegistrationForm(user: UserAccountData): Promise<void> {
    if (user.title.toLowerCase() === 'mrs') {
      await this.titleMrsRadio.check();
    } else {
      await this.titleMrRadio.check();
    }

    await this.signupPasswordInput.fill(user.password);
    await this.daysSelect.selectOption(String(parseInt(user.birth_date, 10)));
    await this.monthsSelect.selectOption(String(parseInt(user.birth_month, 10)));
    await this.yearsSelect.selectOption(user.birth_year);
    await this.newsletterCheckbox.check();
    await this.optinCheckbox.check();

    await this.firstNameInput.fill(user.firstname);
    await this.lastNameInput.fill(user.lastname);
    await this.companyInput.fill(user.company);
    await this.address1Input.fill(user.address1);
    await this.address2Input.fill(user.address2);
    await this.countrySelect.selectOption({ label: user.country });
    await this.stateInput.fill(user.state);
    await this.cityInput.fill(user.city);
    await this.zipcodeInput.fill(user.zipcode);
    await this.mobileNumberInput.fill(user.mobile_number);

    await this.createAccountButton.click();
  }

  /**
   * Click the Continue button on account created / deleted confirmation pages.
   */
  async clickContinue(): Promise<void> {
    await this.continueButton.click();
  }

  /**
   * Delete the currently authenticated account via the header UI link.
   */
  async deleteAccountViaUi(): Promise<void> {
    await this.deleteAccountLink.click();
  }

  /**
   * Click logout from the navbar.
   */
  async logout(): Promise<void> {
    await this.logoutLink.click();
  }
}
