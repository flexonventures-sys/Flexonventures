import type { RegistrationForm } from '@/contract';

import { detailErrors, emergencyOf, emergencyText, shownFields } from './fields';

const form = {
  fields: [
    { key: 'name', state: 'required', isLocked: true },
    { key: 'mobile', state: 'required', isLocked: true },
    { key: 'email', state: 'required', isLocked: false },
    { key: 'dob', state: 'optional', isLocked: false },
    { key: 'tshirt', state: 'off', isLocked: false },
    { key: 'partner', state: 'required', isLocked: true },
  ],
  questions: [{ id: 'q1', label: 'Preferred playing time', answerType: 'short', options: [], isRequired: false }],
  controls: {},
} as unknown as RegistrationForm;

describe('entry step 2 fields', () => {
  it('draws the fields that are not off, then the own questions', () => {
    expect(shownFields(form).map((f) => [f.key, f.required])).toEqual([
      ['email', true],
      ['dob', false],
      ['q1', false],
    ]);
  });
  it('asks for name, a ten-digit mobile and the required answers', () => {
    const fields = shownFields(form);
    expect(detailErrors({ name: '', mobile: '', answers: {} }, fields)).toEqual({ name: 'This is required.', mobile: 'This is required.', email: 'This is required.' });
    expect(detailErrors({ name: 'A', mobile: '983001234', answers: { email: 'a@b.in' } }, fields)).toEqual({ mobile: 'Enter a 10-digit mobile number.' });
    expect(detailErrors({ name: 'A', mobile: '9830012345', answers: { email: 'nope', dob: '1994-05-12' } }, fields)).toEqual({ email: 'Enter an email address with an @.', dob: 'Write the date as DD-MM-YYYY.' });
    expect(detailErrors({ name: 'A', mobile: '9830012345', answers: { email: 'a@b.in', dob: '12-05-1994' } }, fields)).toEqual({});
  });

  it('writes an emergency contact as a name and a ten-digit mobile, and reads it back (PLAY-043)', () => {
    expect(emergencyText('Ritu Sen', '9830099999')).toBe('Ritu Sen, +919830099999');
    expect(emergencyText('', '')).toBe('');
    expect(emergencyOf('Ritu Sen, +919830099999')).toEqual({ name: 'Ritu Sen', mobile: '9830099999' });
    expect(emergencyOf('Ritu Sen')).toEqual({ name: 'Ritu Sen', mobile: '' });
    const fields = shownFields({ ...form, fields: [{ key: 'emergency', state: 'required', isLocked: false }] } as RegistrationForm);
    expect(detailErrors({ name: 'A', mobile: '9830012345', answers: { emergency: emergencyText('Ritu Sen', '983009999') } }, fields)).toEqual({ emergency: 'Give the name and a 10-digit mobile number.' });
    expect(detailErrors({ name: 'A', mobile: '9830012345', answers: { emergency: emergencyText('', '9830099999') } }, fields)).toEqual({ emergency: 'Give the name and a 10-digit mobile number.' });
    expect(detailErrors({ name: 'A', mobile: '9830012345', answers: { emergency: emergencyText('Ritu Sen', '9830099999') } }, fields)).toEqual({});
  });
});
