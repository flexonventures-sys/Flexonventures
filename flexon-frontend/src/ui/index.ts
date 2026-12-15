/**
 * The component kit. Views import UI from here only: `import { Button, Hero } from '@/ui'`.
 * Every component is shown in every state at `/_catalogue`.
 */
export * from './art';
export * from './brand';
export * from './motion';

export { AppBar, type AppBarProps, type AppBarUser, type AppBarVariant } from './AppBar';
export { Avatar, FormSquares, avatarToneOf, initialsOf, type AvatarProps, type AvatarSize, type AvatarTone, type FormSquaresProps } from './Avatar';
export { Bracket, type BracketEntry, type BracketMatch, type BracketProps, type BracketRound } from './Bracket';
export { Button, TextLink, type ButtonProps, type ButtonSize, type ButtonVariant, type TextLinkProps } from './Button';
export { Checkbox, Switch, type CheckboxProps, type SwitchProps } from './Checkbox';
export { Chip, type ChipProps } from './Chip';
export { ChipRow, type ChipRowProps } from './ChipRow';
export { CourtCard, type CourtCardProps, type CourtCardState } from './CourtCard';
export { cx, srOnly } from './cx';
export { DateField, type DateFieldProps } from './DateField';
export { Empty, type EmptyProps } from './Empty';
export { Field, OtpInput, PhoneInput, codeFrom, formatIndianMobile, type FieldProps, type OtpInputProps, type PhoneInputProps } from './Field';
export { InfoProvider, InfoTip, LabelWithInfo, WithInfo, useInfo, type InfoLookup } from './Info';
export { Hero, type HeroAction, type HeroProps } from './Hero';
export { KV, type KVItem, type KVProps } from './KV';
export { LoopVideo, type LoopVideoProps } from './LoopVideo';
export { MomentumStrip, type MomentumRally, type MomentumStripProps } from './MomentumStrip';
export { ConnectionPill, OfflineStrip, type ConnectionPillProps, type OfflineStripProps } from './OfflineStrip';
export { QrCode, qrModules, qrPath, type QrCodeProps } from './QrCode';
export { ProgressBar, type ProgressBarProps } from './ProgressBar';
export { Rail, railIndex, type RailProps } from './Rail';
export { RallyFeedRow, type RallyFeedRowProps } from './RallyFeedRow';
export { Row, type RowProps } from './Row';
export { Scoreboard, GamePointFlag, type ScoreboardProps, type ScoreboardTeam } from './Scoreboard';
export { ScoreBox, scoreBoxWidth } from './ScoreBox';
export { ScoreLines, scoreSummary, type GameScore, type ScoreLinesProps, type ScoreLinesSize, type ScoreState, type Side } from './ScoreLines';
export { Screen, type ScreenProps } from './Screen';
export { Band, SectionHead, type BandProps, type SectionHeadProps } from './SectionHead';
export { Seg, type SegOption, type SegProps } from './Seg';
export { Select, type SelectOption, type SelectProps } from './Select';
export { Sheet, type SheetProps } from './Sheet';
export { SlideToConfirm, CONFIRM_AT, type SlideToConfirmProps } from './SlideToConfirm';
export { StandingsTable, type StandingsRow, type StandingsTableProps } from './StandingsTable';
export { StatTile, type StatTileProps } from './StatTile';
export { Steps, type Step, type StepsProps } from './Steps';
export { MatchHead, MatchRow, StripCard, type MatchHeadProps, type MatchRowProps, type StripCardProps } from './StripCard';
export { TabBar, SideRail, type NavItem, type NavProps, type SideRailProps } from './TabBar';
export { Tabs, type TabItem, type TabsProps } from './Tabs';
export { Badge, LivePill, LiveStatus, Tag, type BadgeProps, type LivePillProps, type LiveStatusProps, type TagProps, type TagTone } from './Tag';
export { Text, type TextProps, type TextTone, type TextVariant } from './Text';
export { Toast, type ToastProps, type ToastTone } from './Toast';
export { ToastLayer } from './ToastLayer';
export { TournamentHeader, TournamentHeaderSkeleton, type TournamentHeaderProps } from './TournamentHeader';
export { TournamentTile, type DateStamp, type TileArt, type TournamentTileProps } from './TournamentTile';
export { useHydrated } from './useHydrated';
export { revealFocused, webStyle } from './webStyle';
export { UpdateBanner, type UpdateBannerProps } from './UpdateBanner';
export { slantEnds, slantRight, steppedTop } from './slant';
export { fitFloor, fitRatio, groupRatio } from './fit';
