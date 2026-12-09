import { View } from 'react-native';

import { kitStyle } from '@/theme';

import { CourtTopDown, type CourtCrop } from '../art/CourtTopDown';
import { Pattern } from './Pattern';

export type HeaderArtProps = { crop?: CourtCrop; testID?: string };

/** The art behind a dark header: the court from above, or (a photo style) the slab with the brand's stripes. */
export function HeaderArt({ crop = 'full', testID }: HeaderArtProps) {
  if (kitStyle.hero !== 'photo') return <CourtTopDown crop={crop} testID={testID} />;
  return (
    <View testID={testID} aria-hidden pointerEvents="none" className="absolute inset-0 bg-slab">
      <Pattern kind="stripes" onSlab className="-right-5 top-0 h-full w-[210px] md:w-[280px]" />
    </View>
  );
}
