import { AsyncLocalStorage } from 'node:async_hooks';
import { getSetting } from './finance';
import { moneyFormatById, setMoneyFormatResolver, type MoneyFormat } from '../money';

/** The user's `money_format` setting as a preset (US dollar when unset). */
export function getMoneyFormat(userId: number): MoneyFormat {
	return moneyFormatById(getSetting(userId, 'money_format'));
}

// One process serves every user, so the format formatMoney and
// parseAmountToCents default to is per request, not a module global.
const requestFormat = new AsyncLocalStorage<MoneyFormat>();
setMoneyFormatResolver(() => requestFormat.getStore());

/** Run a request (its actions, loads, and SSR render) with this money format as the default. */
export function withMoneyFormat<T>(format: MoneyFormat, fn: () => T): T {
	return requestFormat.run(format, fn);
}
