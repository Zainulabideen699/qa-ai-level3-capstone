/**
 * Test user account structure for Automation Exercise registration & API payloads.
 */
export interface UserAccountData {
  name: string;
  email: string;
  password: string;
  title: string;
  birth_date: string;
  birth_month: string;
  birth_year: string;
  firstname: string;
  lastname: string;
  company: string;
  address1: string;
  address2: string;
  country: string;
  zipcode: string;
  state: string;
  city: string;
  mobile_number: string;
}

/**
 * Generates unique user account data using high-resolution timestamps
 * to ensure test isolation and prevent duplicate account collisions.
 */
export function generateUniqueUser(prefix: string = 'testuser'): UserAccountData {
  const timestamp = Date.now();
  const randomSuffix = Math.floor(Math.random() * 10000);
  const uniqueId = `${timestamp}_${randomSuffix}`;

  return {
    name: `${prefix}_${uniqueId}`,
    email: `${prefix}_${uniqueId}@example.com`,
    password: 'Password123!',
    title: 'Mr',
    birth_date: '15',
    birth_month: '06',
    birth_year: '1995',
    firstname: 'Automation',
    lastname: 'Tester',
    company: 'QA Labs Inc',
    address1: '742 Evergreen Terrace',
    address2: 'Apt 4B',
    country: 'United States',
    zipcode: '97477',
    state: 'Oregon',
    city: 'Springfield',
    mobile_number: '5551234567',
  };
}

/**
 * Strictly invented dummy payment details for the practice site's simulated checkout form.
 * Never use real card numbers or personal financial data.
 */
export interface DummyPaymentData {
  nameOnCard: string;
  cardNumber: string;
  cvc: string;
  expiryMonth: string;
  expiryYear: string;
}

export function generateDummyPayment(cardholderName: string = 'QA Practice Cardholder'): DummyPaymentData {
  return {
    nameOnCard: cardholderName,
    cardNumber: '4111111111110000',
    cvc: '123',
    expiryMonth: '12',
    expiryYear: '2030',
  };
}

/**
 * Parse a currency string (e.g. "Rs. 1,500") into its numeric value.
 */
export function parseCurrencyAmount(priceText: string): number {
  const cleaned = (priceText || '').replace(/,/g, '');
  const match = cleaned.match(/[-+]?[0-9]*\.?[0-9]+/);
  return match ? parseFloat(match[0]) : 0;
}
