;(function () {
  var KEY = 'pi_currency'
  var root = document.documentElement
  var valid = function (c) {
    return c === 'eur' || c === 'gbp'
  }
  var saved = null
  try {
    saved = localStorage.getItem(KEY)
  } catch (e) {}
  var initial = saved
  if (!valid(initial)) {
    // No choice yet: default to GBP for en-GB browsers, EUR otherwise.
    var lang = String((navigator.languages && navigator.languages[0]) || navigator.language || '')
    initial = /^en-gb$/i.test(lang) ? 'gbp' : 'eur'
  }
  root.setAttribute('data-currency', initial)
  var formatters = {}
  window.piCurrency = {
    get: function () {
      return root.getAttribute('data-currency') === 'gbp' ? 'gbp' : 'eur'
    },
    set: function (c) {
      if (!valid(c)) return
      root.setAttribute('data-currency', c)
      try {
        localStorage.setItem(KEY, c)
      } catch (e) {}
      window.dispatchEvent(new CustomEvent('currency-change', { detail: c }))
    },
    // Mirrors formatPrice() in src/lib/catalog.ts
    format: function (n, c) {
      c = valid(c) ? c : window.piCurrency.get()
      var num = Number(n) || 0
      var digits = Number.isInteger(num) ? 0 : 2
      var key = c + digits
      if (!formatters[key]) {
        formatters[key] = new Intl.NumberFormat('en-GB', {
          style: 'currency',
          currency: c.toUpperCase(),
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        })
      }
      return formatters[key].format(num)
    },
  }
})()
