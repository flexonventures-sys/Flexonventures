import { entriesCsv, rupeesCell, venueStamp } from './csv';

describe('entries CSV', () => {
  it('writes one row per entry with answers, rupees with two decimals and venue times', () => {
    const csv = entriesCsv(
      [
        {
          number: 'FX-2471',
          categoryName: "Men's doubles 3.5",
          players: [{ name: 'Aarav Sen' }, { name: 'Kabir Mehta' }],
          teamName: null,
          status: 'pending_review',
          feePaise: 140_000,
          paidAt: '2026-10-01T04:00:00.000Z',
          isPaidAtDesk: false,
          createdAt: '2026-10-01T03:55:00.000Z',
          answers: { tshirt: 'L', 'q-1': 'Salt Lake, "North" court' },
        },
      ],
      {
        fields: [
          { key: 'name', state: 'required' },
          { key: 'tshirt', state: 'optional' },
          { key: 'club', state: 'off' },
        ],
        questions: [{ id: 'q-1', label: 'Which club?' }],
      },
    );
    const [head, row] = csv.split('\r\n');
    expect(head).toBe(
      'Entry,Category,Players,Team,Status,Fee (₹),Paid at,Paid at the desk,Entered at,T-shirt size,Which club?',
    );
    expect(row).toBe(
      'FX-2471,Men\'s doubles 3.5,Aarav Sen / Kabir Mehta,,pending review,1400.00,2026-10-01 09:30,no,2026-10-01 09:25,L,"Salt Lake, ""North"" court"',
    );
  });

  it('neutralises cells a spreadsheet would run as a formula (SEC-10)', () => {
    const csv = entriesCsv(
      [
        {
          number: 'FX-1',
          categoryName: '+Open',
          players: [{ name: '=HYPERLINK("http://x","y")' }],
          teamName: '@team',
          status: 'confirmed',
          feePaise: 0,
          paidAt: null,
          isPaidAtDesk: false,
          createdAt: '2026-10-01T03:55:00.000Z',
          answers: { 'q-1': '-2+3', 'q-2': '\tcmd', 'q-3': '\rx', 'q-4': 'safe - text' },
        },
      ],
      { fields: [], questions: ['q-1', 'q-2', 'q-3', 'q-4'].map((id) => ({ id, label: id })) },
    );
    const row = csv.split('\r\n')[1];
    expect(row).toBe(`FX-1,'+Open,"'=HYPERLINK(""http://x"",""y"")",'@team,confirmed,0.00,,no,2026-10-01 09:25,'-2+3,'\tcmd,"'\rx",safe - text`);
  });

  it('formats amounts and times', () => {
    expect(rupeesCell(140_050)).toBe('1400.50');
    expect(venueStamp('2026-12-12T18:29:00.000Z')).toBe('2026-12-12 23:59');
  });
});
