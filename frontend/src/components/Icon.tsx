import React from 'react';
import Feather from '@expo/vector-icons/Feather';
import type {IconProps} from './Icon.types';
export function Icon({name, size = 20, color = '#22654D'}: IconProps) {
  return (
    <Feather
      name={name}
      size={size}
      color={color}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
