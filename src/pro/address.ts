/** Where a framed print goes. The order page and the order server check it the same way. */
export const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

export const FIELDS = ['name', 'phone', 'email', 'line1', 'line2', 'city', 'region', 'pin'] as const;
export type Field = (typeof FIELDS)[number];
export type Address = Record<Field, string>;

const text = (min: number, max: number) => (s: string) => s.length >= min && s.length <= max;
const RULES: Record<Field, [(s: string) => boolean, string]> = {
  name: [text(2, 80), 'Enter the name for the parcel.'],
  phone: [(s) => /^[6-9]\d{9}$/.test(s), 'Enter a 10-digit Indian mobile number.'],
  email: [(s) => s.length <= 120 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/.test(s), 'Enter an email address like asha@example.com.'],
  line1: [text(5, 120), 'Enter the house and street.'],
  line2: [text(0, 120), 'Keep this under 120 characters.'],
  city: [text(2, 60), 'Enter the city, town or village.'],
  region: [(s) => STATES.includes(s), 'Choose a state.'],
  pin: [(s) => /^[1-9]\d{5}$/.test(s), 'Enter a 6-digit PIN code.'],
};

/** The address tidied up, or what is wrong with each field. */
export function checkAddress(raw: Record<string, unknown>): { address: Address; errors: Partial<Address> } {
  const address = {} as Address;
  const errors: Partial<Address> = {};
  for (const field of FIELDS) {
    // Line breaks and other invisible characters have no place in an address.
    let value = typeof raw[field] === 'string' ? raw[field].replace(/[\p{Cc}\s]+/gu, ' ').trim() : '';
    if (field === 'phone') value = value.replace(/[\s()-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '');
    if (field === 'pin') value = value.replace(/\s/g, '');
    address[field] = value;
    const [ok, message] = RULES[field];
    if (!ok(value)) errors[field] = message;
  }
  return { address, errors };
}
