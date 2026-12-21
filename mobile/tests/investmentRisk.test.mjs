import assert from 'node:assert/strict';
import test from 'node:test';

import { assessInvestmentRisk } from '../src/utils/investmentRisk.ts';

const scenarios = [0, 0.01, 0.05, 0.10, 0.20];

test('a new account can assess just the proposed purchase', () => {
  const result = assessInvestmentRisk(scenarios, 500, 50, null);
  assert.equal(result.breaches, 1);
  assert.equal(result.percentage, 20);
  assert.equal(result.largestLoss, 100);
  assert.equal(result.stressPercent, 0);
});

test('a smaller loss budget or larger position increases breaches', () => {
  assert.equal(assessInvestmentRisk(scenarios, 500, 5, null).percentage, 60);
  assert.equal(assessInvestmentRisk(scenarios, 500 + 250, 50, null).percentage, 40);
  assert.equal(assessInvestmentRisk(scenarios, 500, 0, null).percentage, 80);
});

test('bearish sentiment stresses the same position without allowing losses above its value', () => {
  const result = assessInvestmentRisk(scenarios, 500, 50, -0.8);
  assert.equal(result.stressPercent, 40);
  assert.equal(result.percentage, 40);
  assert.equal(assessInvestmentRisk([0.9], 500, 50, -1).largestLoss, 500);
  assert.equal(assessInvestmentRisk(scenarios, 500, 50, 0.8).percentage, 20);
});

test('equal losses and sub-cent differences do not count as breaches', () => {
  const result = assessInvestmentRisk([0.10, 0.100004, 0.100006], 1000, 100, null);
  assert.equal(result.breaches, 1);
  assert.equal(assessInvestmentRisk([], 500, 5, null).percentage, null);
});

test('small negative scores preserve the adjustment shown to the user', () => {
  const result = assessInvestmentRisk([0.10], 1000, 100, -0.0049);
  assert.equal(result.stressPercent, 0.245);
  assert.equal(result.breaches, 1);
});
