import React from 'react';
import {Text} from 'react-native';
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Feather.json';
import type {IconProps} from './Icon.types';

// Load the same bundled icon font on web without importing native Expo modules.
if (
  typeof document !== 'undefined' &&
  !document.getElementById('returnhelper-icon-font')
) {
  const fontUrl = require('@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Feather.ttf');
  const style = document.createElement('style');
  style.id = 'returnhelper-icon-font';
  style.textContent = `@font-face {font-family: ReturnHelperFeather; src: url("${fontUrl}") format("truetype"); font-display: swap;}`;
  document.head.appendChild(style);
}
export function Icon({name, size = 20, color = '#22654D'}: IconProps) {
  return (
    <Text
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        fontFamily: 'ReturnHelperFeather',
        fontSize: size,
        color,
        lineHeight: size + 2,
      }}
    >
      {String.fromCodePoint(glyphs[name])}
    </Text>
  );
}
