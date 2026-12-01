import assert from 'node:assert/strict';
import test from 'node:test';
import { ENQUIRY_STATUSES, isEnquiryStatus } from '../app/lib/enquiry-review.ts';

test('only recognised enquiry statuses can be saved', () => {
  for (const status of ENQUIRY_STATUSES) assert.equal(isEnquiryStatus(status), true);
  for (const status of ['', 'paid', 'NEW', null, 1, {}]) assert.equal(isEnquiryStatus(status), false);
});
