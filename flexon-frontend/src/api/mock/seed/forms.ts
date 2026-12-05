import type { EntryControls, FieldState, FormFieldKey, OwnQuestion, RegistrationForm, TournamentType } from '../../../contract';

const field = (key: FormFieldKey, state: FieldState, isLocked = false) => ({ key, state, isLocked });

/** The prototype's default form for each tournament type (audit section 4, "Default form"). */
export function entryForm(type: TournamentType, controls: EntryControls, questions: OwnQuestion[] = []): RegistrationForm {
  return {
    fields: [
      field('name', 'required', true),
      field('mobile', 'required', true),
      field('email', 'required'),
      field('dob', 'optional'),
      field('gender', 'required'),
      field('dupr', 'optional'),
      field('tshirt', 'optional'),
      field('club', 'off'),
      field('emergency', 'off'),
      field('photo', 'off'),
      ...(type === 'doubles' ? [field('partner', 'required', true)] : []),
      ...(type === 'league' ? [field('team', 'required', true), field('owner', 'required', true), field('roster', 'optional')] : []),
      field('rules', 'required', true),
    ],
    questions,
    controls,
  };
}
