/**
 * A small QR renderer built from plain Views: no native module, no network.
 * Used for the salon join code on the Settings screen.
 */
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import qrcode from 'qrcode-generator';
import { colors, radius } from '../shared/theme';

export function QrCode({
  value,
  size = 190,
  dark = colors.ink900,
  light = colors.white,
}: {
  value: string;
  size?: number;
  dark?: string;
  light?: string;
}) {
  const { count, cells } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    const rows: boolean[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) rows.push(qr.isDark(r, c));
    }
    return { count: n, cells: rows };
  }, [value]);

  const cell = size / count;

  return (
    <View style={[styles.frame, { width: size + cell * 4, height: size + cell * 4, backgroundColor: light }]}>
      <View style={{ width: size, height: size, flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((on, index) => (
          <View
            key={index}
            style={{
              width: cell,
              height: cell,
              backgroundColor: on ? dark : light,
            }}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
});
