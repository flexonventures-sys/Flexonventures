import { Asset } from 'expo-asset';
import { View } from 'react-native';

import { cx } from '../cx';
import { webStyle } from '../webStyle';

export type PhotoProps = {
  /** A bundled image (`require(...)`) or a URL. */
  source: number | string;
  /** CSS background-position: which part of the picture stays in view when it is cropped. */
  position?: string;
  className?: string;
  testID?: string;
};

/** A photograph that covers its box (a hero, a tile). Decorative: the words beside it say what it shows. */
export function Photo({ source, position = '50% 50%', className, testID }: PhotoProps) {
  const uri = typeof source === 'string' ? source : Asset.fromModule(source).uri;
  return (
    <View
      testID={testID}
      aria-hidden
      className={cx('h-full w-full', className)}
      style={webStyle({
        backgroundImage: `url("${uri}")`,
        backgroundSize: 'cover',
        backgroundPosition: position,
        backgroundRepeat: 'no-repeat',
      })}
    />
  );
}
