const STORAGE_KEYS = {
  LAST_EXCHANGE_RATE: 'lastExchangeRate',
  EXCHANGE_RATE_HISTORY: 'exchangeRateHistory'
};

const MAX_HISTORY_COUNT = 10;

function getDefaultProfitMargin(costPrice) {
  if (costPrice < 20) return 1.5;
  if (costPrice < 40) return 0.8;
  if (costPrice < 80) return 0.5;
  if (costPrice < 120) return 0.4;
  if (costPrice < 180) return 0.37;
  if (costPrice < 200) return 0.35;
  if (costPrice < 1500) return 0.3;
  if (costPrice < 4000) return 0.28;
  return 0.25;
}

function calculateByDefaultFormula(costPrice, exchangeRate) {
  const platformCommission = 12;

  const commissionRate = 1 - platformCommission / 100;

  const profitMargin = getDefaultProfitMargin(costPrice);

  const retailPriceRmb = Math.ceil((costPrice * (1 + profitMargin)) / commissionRate);

  const customerPriceUsd = retailPriceRmb / exchangeRate;
  const profitRmb = retailPriceRmb * commissionRate - costPrice;

  return {
    customerPriceUsd,
    profitRmb
  };
}

function formatMoney(value, symbol) {
  return `${symbol}${value.toFixed(2)}`;
}

function getStorage(items) {
  return new Promise((resolve) => {
    chrome.storage.local.get(items, resolve);
  });
}

function setStorage(items) {
  return new Promise((resolve) => {
    chrome.storage.local.set(items, resolve);
  });
}

function normalizeRate(rateValue) {
  const numberValue = Number(rateValue);
  if (!Number.isFinite(numberValue) || numberValue <= 0) {
    return null;
  }
  return Number(numberValue.toFixed(4));
}

function renderRateHistory(history) {
  const historySelect = document.getElementById('rateHistory');
  if (!historySelect) return;

  historySelect.innerHTML = '';

  const placeholderOption = document.createElement('option');
  placeholderOption.value = '';
  placeholderOption.textContent = '历史汇率（点击选择）';
  historySelect.appendChild(placeholderOption);

  history.forEach((rate) => {
    const option = document.createElement('option');
    option.value = String(rate);
    option.textContent = String(rate);
    historySelect.appendChild(option);
  });
}

async function saveExchangeRate(rateValue) {
  const normalizedRate = normalizeRate(rateValue);
  if (normalizedRate === null) {
    return;
  }

  const stored = await getStorage([STORAGE_KEYS.EXCHANGE_RATE_HISTORY]);
  const oldHistory = Array.isArray(stored[STORAGE_KEYS.EXCHANGE_RATE_HISTORY])
    ? stored[STORAGE_KEYS.EXCHANGE_RATE_HISTORY]
    : [];

  const mergedHistory = [
    normalizedRate,
    ...oldHistory.filter(item => Number(item) !== normalizedRate)
  ].slice(0, MAX_HISTORY_COUNT);

  await setStorage({
    [STORAGE_KEYS.LAST_EXCHANGE_RATE]: normalizedRate,
    [STORAGE_KEYS.EXCHANGE_RATE_HISTORY]: mergedHistory
  });

  renderRateHistory(mergedHistory);
}

async function initializeRateData() {
  const exchangeRateInput = document.getElementById('exchangeRate');
  const stored = await getStorage([
    STORAGE_KEYS.LAST_EXCHANGE_RATE,
    STORAGE_KEYS.EXCHANGE_RATE_HISTORY
  ]);

  const lastRate = normalizeRate(stored[STORAGE_KEYS.LAST_EXCHANGE_RATE]);
  const history = Array.isArray(stored[STORAGE_KEYS.EXCHANGE_RATE_HISTORY])
    ? stored[STORAGE_KEYS.EXCHANGE_RATE_HISTORY].map(normalizeRate).filter(item => item !== null)
    : [];

  if (lastRate !== null) {
    exchangeRateInput.value = String(lastRate);
  }

  renderRateHistory(history);
}

function renderResult() {
  const costInput = document.getElementById('costPrice');
  const exchangeRateInput = document.getElementById('exchangeRate');
  const customerPriceEl = document.getElementById('customerPrice');
  const profitValueEl = document.getElementById('profitValue');

  const costPrice = Number(costInput.value);
  const exchangeRate = Number(exchangeRateInput.value);

  if (!Number.isFinite(costPrice) || costPrice <= 0 || !Number.isFinite(exchangeRate) || exchangeRate <= 0) {
    customerPriceEl.textContent = '$0.00';
    profitValueEl.textContent = '¥0.00';
    return;
  }

  const { customerPriceUsd, profitRmb } = calculateByDefaultFormula(costPrice, exchangeRate);
  customerPriceEl.textContent = formatMoney(customerPriceUsd, '$');
  profitValueEl.textContent = formatMoney(profitRmb, '¥');
}

document.addEventListener('DOMContentLoaded', () => {
  const costInput = document.getElementById('costPrice');
  const exchangeRateInput = document.getElementById('exchangeRate');
  const rateHistorySelect = document.getElementById('rateHistory');
  const clearHistoryButton = document.getElementById('clearHistory');

  costInput.addEventListener('input', renderResult);
  costInput.addEventListener('change', renderResult);
  exchangeRateInput.addEventListener('input', renderResult);
  exchangeRateInput.addEventListener('change', renderResult);

  exchangeRateInput.addEventListener('change', async () => {
    await saveExchangeRate(exchangeRateInput.value);
    renderResult();
  });

  exchangeRateInput.addEventListener('blur', async () => {
    await saveExchangeRate(exchangeRateInput.value);
  });

  rateHistorySelect.addEventListener('change', () => {
    if (!rateHistorySelect.value) {
      return;
    }
    exchangeRateInput.value = rateHistorySelect.value;
    renderResult();
  });

  clearHistoryButton.addEventListener('click', async () => {
    await setStorage({
      [STORAGE_KEYS.EXCHANGE_RATE_HISTORY]: []
    });
    renderRateHistory([]);
    rateHistorySelect.value = '';
  });

  initializeRateData().then(() => {
    renderResult();
  });
});
