"""Run with Python 3 and Node 22+ from the repository root."""
from decimal import Decimal, ROUND_HALF_UP
import json
from random import Random
import subprocess


def currency(value):
    return Decimal(value).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def main():
    rng = Random(471)
    cases = []

    def sample(key, data, expect):
        cases.append([key, {k: str(v) for k, v in data.items()},
                      {k: str(int(currency(v) * 100)) for k, v in expect.items()}])

    for _ in range(1000):
        a, b, c = sorted(Decimal(rng.randrange(10**15)) / 100 for _ in range(3))
        pct = Decimal(rng.randrange(10001)) / 100
        days, months = rng.randrange(1, 36501), rng.randrange(1, 1201)
        year = rng.choice([360, 365, 366])
        interest = currency(c * pct * days / 100 / year)
        sample('banking', dict(principal=c, rate=pct, days=days, year=year, fees=b, paid=a),
               {'Interest': interest, 'Balance': c + interest + b - a})
        gap = max(0, c - b - a)
        sample('family', dict(costs=c, income=b, paid=a, months=months),
               {'Monthly gap': gap, 'Period gap': gap * months})
        sample('injury', dict(medical=c, monthly=b, months=months, other=b, paid=a),
               {'Lost income': b * months, 'Outstanding': c + b * months + b - a})
        sample('estates', dict(value=c, debt=b, share=pct, beneficiary='B'),
               {'Allocation': currency((c - b) * pct / 100)})
        sample('insolvency', dict(claimed=c, admitted=b, paid=a),
               {'Not admitted': c - b, 'Admitted balance': b - a})
        royalty = currency((c - b) * pct / 100)
        sample('media', dict(revenue=c, deductions=b, rate=pct, paid=a),
               {'Royalty': royalty, 'Balance' if royalty >= a else 'Credit': abs(royalty - a)})

    code = """
    import {compute} from './app/specialist-plans.js'
    import assert from 'node:assert/strict'
    import {readFileSync} from 'node:fs'
    const tests=JSON.parse(readFileSync(0,'utf8'))
    for(const [id,v,expected] of tests){
      const actual=Object.entries(compute(id,v)).map(([key,n])=>[key,n.toString()])
      assert.deepEqual(Object.fromEntries(actual),expected)
    }
    console.log(tests.length,'calculations matched independent decimal arithmetic')
    """
    subprocess.run(['node', '--input-type=module', '-e', code],
                   input=json.dumps(cases), text=True, check=True)


if __name__ == '__main__':
    main()
