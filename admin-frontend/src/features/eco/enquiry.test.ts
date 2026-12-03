import { emptyEnquiry, toEnquiryInput, validateEnquiry } from './enquiry';

const valid = { name: 'Test Person', mobile: '9830000000', email: 'test@example.com', message: 'We want two courts built.', pillar: 'builds' as const };

describe('validateEnquiry', () => {
  it('passes a complete enquiry', () => {
    expect(validateEnquiry(valid)).toEqual({});
  });

  it('flags every required field of the empty form', () => {
    expect(Object.keys(validateEnquiry(emptyEnquiry(null))).sort()).toEqual(['email', 'message', 'mobile', 'name', 'pillar']);
  });

  it('keeps a preset pillar', () => {
    expect(validateEnquiry(emptyEnquiry('venues')).pillar).toBeUndefined();
  });

  it('refuses a nine-digit mobile and one that does not start 6 to 9', () => {
    expect(validateEnquiry({ ...valid, mobile: '983000000' }).mobile).toBeDefined();
    expect(validateEnquiry({ ...valid, mobile: '1234567890' }).mobile).toBeDefined();
  });

  it('refuses an email with no @ or no domain', () => {
    expect(validateEnquiry({ ...valid, email: 'test.example.com' }).email).toBeDefined();
    expect(validateEnquiry({ ...valid, email: 'test@example' }).email).toBeDefined();
  });

  it('refuses a one-letter name and a message under 10 characters, spaces trimmed', () => {
    expect(validateEnquiry({ ...valid, name: ' A ' }).name).toBeDefined();
    expect(validateEnquiry({ ...valid, message: '  short   ' }).message).toBeDefined();
  });
});

describe('toEnquiryInput', () => {
  it('trims, lowers the email and puts +91 in front of the mobile', () => {
    expect(toEnquiryInput({ ...valid, name: ' Test Person ', email: ' Test@Example.com ' }, 'builds', 'client-123456')).toEqual({
      clientId: 'client-123456',
      name: 'Test Person',
      mobile: '+919830000000',
      email: 'test@example.com',
      message: 'We want two courts built.',
      pillar: 'builds',
    });
  });
});
