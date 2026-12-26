import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAccessSpecialCar,
  canManageTargetRole,
  formatTaggedName,
  getRoleBadgeMeta,
  isOwnerEmail,
  isStaffRole,
  OWNER_EMAIL,
  validateYouTubeChannelUrl,
} from './roles';

test('isOwnerEmail checks verified owner account strictly', () => {
  assert.equal(isOwnerEmail(OWNER_EMAIL, true), true);
  assert.equal(isOwnerEmail(OWNER_EMAIL.toUpperCase(), true), true);
  assert.equal(isOwnerEmail(OWNER_EMAIL, false), false);
  assert.equal(isOwnerEmail('someoneelse@gmail.com', true), false);
  assert.equal(isOwnerEmail(null, true), false);
});

test('isStaffRole allows owner and admin only', () => {
  assert.equal(isStaffRole('owner'), true);
  assert.equal(isStaffRole('admin'), true);
  assert.equal(isStaffRole('yt'), false);
  assert.equal(isStaffRole('player'), false);
});

test('canAccessSpecialCar enforces YT and Owner access', () => {
  assert.equal(canAccessSpecialCar('yt', 'player', false), false);
  assert.equal(canAccessSpecialCar('yt', 'yt', false), true);
  assert.equal(canAccessSpecialCar('yt', 'admin', false), true);
  assert.equal(canAccessSpecialCar('yt', 'player', true), true);
  assert.equal(canAccessSpecialCar('owner', 'admin', false), false);
  assert.equal(canAccessSpecialCar('owner', 'owner', true), true);
  assert.equal(canAccessSpecialCar(undefined, 'player', false), true);
});

test('canManageTargetRole protects Owner and blocks non-staff promotions', () => {
  assert.equal(canManageTargetRole('player', false, 'player', 'admin').allowed, false);
  assert.equal(canManageTargetRole('yt', false, 'player', 'yt').allowed, false);
  assert.equal(canManageTargetRole('admin', false, 'player', 'admin').allowed, true);
  assert.equal(canManageTargetRole('admin', false, 'player', 'yt').allowed, true);
  assert.equal(canManageTargetRole('admin', false, 'owner', 'player').allowed, false);
  assert.equal(canManageTargetRole('admin', false, 'player', 'owner').allowed, false);
  assert.equal(canManageTargetRole('owner', true, 'admin', 'player').allowed, true);
  assert.equal(canManageTargetRole('owner', true, 'player', 'owner').allowed, false);
});

test('validateYouTubeChannelUrl accepts valid channel formats and blocks unsafe URLs', () => {
  const handle = validateYouTubeChannelUrl('https://www.youtube.com/@SpeedRacerTV');
  assert.equal(handle.valid, true);
  assert.equal(handle.normalizedUrl, 'https://www.youtube.com/@SpeedRacerTV');

  const bareHandle = validateYouTubeChannelUrl('@ProDriver');
  assert.equal(bareHandle.valid, true);
  assert.equal(bareHandle.normalizedUrl, 'https://www.youtube.com/@ProDriver');

  const chanId = validateYouTubeChannelUrl('https://youtube.com/channel/UC1234567890abcdef');
  assert.equal(chanId.valid, true);
  assert.equal(chanId.normalizedUrl, 'https://www.youtube.com/channel/UC1234567890abcdef');

  const custom = validateYouTubeChannelUrl('https://m.youtube.com/c/TurboChannel/');
  assert.equal(custom.valid, true);
  assert.equal(custom.normalizedUrl, 'https://www.youtube.com/c/TurboChannel');

  // Blocked domains / schemes / non-channel paths
  assert.equal(validateYouTubeChannelUrl('javascript:alert(1)').valid, false);
  assert.equal(validateYouTubeChannelUrl('https://evil.com/@SpeedRacer').valid, false);
  assert.equal(validateYouTubeChannelUrl('http://127.0.0.1:3000/@test').valid, false);
  assert.equal(validateYouTubeChannelUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ').valid, false);
  assert.equal(validateYouTubeChannelUrl('').valid, false);
});

test('formatTaggedName and getRoleBadgeMeta return expected OWNER/ADMIN/YT tags', () => {
  assert.equal(formatTaggedName('Alex', 'owner'), '[OWNER] Alex');
  assert.equal(formatTaggedName('Sam', 'admin'), '[ADMIN] Sam');
  assert.equal(formatTaggedName('Kai', 'yt'), '[YT] Kai');
  assert.equal(formatTaggedName('Pat', 'player'), 'Pat');
  assert.equal(getRoleBadgeMeta('yt')?.label, 'YT');
  assert.equal(getRoleBadgeMeta('owner')?.label, 'OWNER');
  assert.equal(getRoleBadgeMeta('player'), null);
});
