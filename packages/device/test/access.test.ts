import { describe, expect, it } from 'vitest';
import { accessFromError, accessSteps, assessAccess, type AccessProbe } from '../src/access';

const ok: AccessProbe = {
  platform: 'android', native: false, secure: true, webBluetooth: true,
  bluetoothOn: true, bluetoothPermission: 'unknown', lanPermission: 'unknown',
};

describe('Freigaben prüfen', () => {
  it('der Simulator braucht nichts, auch wenn sonst alles fehlt', () => {
    expect(assessAccess('sim', { ...ok, secure: false, webBluetooth: false, bluetoothOn: false, bluetoothPermission: 'denied', lanPermission: 'denied' })).toBeNull();
  });

  it('warnt nicht, wenn alles da ist oder sich nicht feststellen lässt', () => {
    expect(assessAccess('ble', ok)).toBeNull();
    expect(assessAccess('ble', { ...ok, bluetoothOn: null })).toBeNull();
    expect(assessAccess('wlan', ok)).toBeNull();
  });

  it('erkennt die Bluetooth-Probleme in sinnvoller Reihenfolge', () => {
    expect(assessAccess('ble', { ...ok, secure: false, webBluetooth: false })).toBe('insecure');
    expect(assessAccess('ble', { ...ok, webBluetooth: false })).toBe('unsupported');
    expect(assessAccess('ble', { ...ok, bluetoothPermission: 'denied', bluetoothOn: false })).toBe('denied');
    expect(assessAccess('ble', { ...ok, bluetoothOn: false })).toBe('off');
  });

  it('die Android-App braucht kein Web Bluetooth und kein https', () => {
    expect(assessAccess('ble', { ...ok, native: true, secure: false, webBluetooth: false })).toBeNull();
    expect(assessAccess('ble', { ...ok, native: true, bluetoothPermission: 'denied' })).toBe('denied');
  });

  it('WLAN fragt nur nach dem Heimnetz', () => {
    expect(assessAccess('wlan', { ...ok, webBluetooth: false, bluetoothOn: false })).toBeNull();
    expect(assessAccess('wlan', { ...ok, lanPermission: 'denied' })).toBe('lanDenied');
  });

  it('ordnet Verbindungsfehler ein, Abbrechen ist kein Problem', () => {
    expect(accessFromError({ name: 'NotAllowedError', message: 'Permission denied' })).toBe('denied');
    expect(accessFromError({ name: 'SecurityError', message: '' })).toBe('denied');
    expect(accessFromError({ name: 'NotFoundError', message: 'Bluetooth adapter not available.' })).toBe('off');
    expect(accessFromError({ name: 'NotFoundError', message: 'User cancelled the requestDevice() chooser.' })).toBeNull();
    expect(accessFromError(null)).toBeNull();
  });

  it('gibt passende Schritte je Plattform', () => {
    expect(accessSteps('unsupported', { platform: 'ios', native: false })).toEqual(['ios', 'iosBluefy', 'copyLink']);
    expect(accessSteps('unsupported', { platform: 'desktop', native: false })).toEqual(['otherBrowser', 'copyLink']);
    expect(accessSteps('denied', { platform: 'android', native: false })).toEqual(['site', 'androidBrowser', 'retry']);
    expect(accessSteps('denied', { platform: 'android', native: true })).toEqual(['androidApp', 'retry']);
    expect(accessSteps('off', { platform: 'desktop', native: false })).toEqual(['btOnPc', 'retry']);
  });
});
