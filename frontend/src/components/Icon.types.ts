import type glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Feather.json';
export type IconName = keyof typeof glyphs;
export type IconProps = {name: IconName; size?: number; color?: string};
