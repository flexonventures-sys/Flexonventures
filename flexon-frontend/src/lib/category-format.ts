/** Dates and money as the category lines write them (kept apart so copy files stay free of locale work). */
import { formatDate as day } from './format';
import { formatInr as inr } from './money';

export const formatDate = (date: string) => day(date, { year: true });
export const formatInr = (paise: number) => inr(paise, { wholeRupees: true });
