import { View } from 'react-native';

import { kit } from '@/copy/en';
import { kitStyle } from '@/theme';

import { Ball } from './art/Ball';
import { Icon } from './art/Icon';
import { Avatar, type AvatarTone } from './Avatar';
import { Logo } from './brand/Logo';
import { Button } from './Button';
import { PressScale } from './motion/PressScale';
import { Badge } from './Tag';
import { Text } from './Text';
import { cx } from './cx';

export type AppBarVariant = 'home' | 'play' | 'organiser' | 'owner';

/** `photoUrl`: the person's own photo in place of the initials (a player's profile photo). */
export type AppBarUser = { name: string; tone?: AvatarTone; photoUrl?: string | null };

export type AppBarProps = {
  variant: AppBarVariant;
  /** Signed-in person; omit for the Log in pill (Play) or nothing (home). */
  user?: AppBarUser;
  /** Unread alerts on the bell (Play only). */
  unread?: number;
  onHome?: () => void;
  onBell?: () => void;
  onLogin?: () => void;
  /** Play: a Register pill beside Log in for a visitor with no account yet. */
  onRegister?: () => void;
  onAccount?: () => void;
  /** Organiser and team owner: a Log out pill beside the account, from md (phones reach it from the account). */
  onLogout?: () => void;
  testID?: string;
};

/**
 * The top bar: the brand (the FLEXON Ventures logo on the home, its symbol with PLAY on Play; the ball and the
 * FLEXON wordmark in a style without a logo), a role name for organiser and team owner, the bell with its badge, and
 * Log in or the account. With a logo, Play and the home sit on a light bar; the consoles keep the dark slab.
 */
export function AppBar({
  variant,
  user,
  unread = 0,
  onHome,
  onBell,
  onLogin,
  onRegister,
  onAccount,
  onLogout,
  testID,
}: AppBarProps) {
  const isPlay = variant === 'play';
  const role =
    variant === 'organiser'
      ? kit.brand.organiser
      : variant === 'owner'
        ? kit.brand.teamOwner
        : null;
  const brandLabel = isPlay ? `${kit.brand.flexon} ${kit.brand.play}` : kit.brand.flexon;
  const logo = kitStyle.mark === 'logo';
  const light = logo && !role;
  const ink = light ? 'on-bar' : 'on-slab';

  return (
    <View
      testID={testID}
      role="banner"
      className={cx(
        'h-14 flex-row items-center gap-2 px-3 md:gap-2.5 md:px-6 lg:h-[60px] lg:px-8',
        light ? 'border-b border-bar-line bg-bar' : 'bg-slab',
      )}
    >
      <PressScale
        role="link"
        accessibilityLabel={kit.appBar.home(brandLabel)}
        onPress={onHome}
        className="min-h-[44px] flex-row items-center gap-1.5 md:gap-2"
      >
        {logo ? (
          variant === 'home' ? (
            <Logo name="secondary" height={28} decorative />
          ) : (
            <>
              <Logo name="symbol" height={24} onSlab={!light} decorative />
              {isPlay ? (
                <Text variant="display-md" tone="inherit" className="ml-1 font-display-black text-display-section text-on-bar">
                  {kit.brand.play}
                </Text>
              ) : null}
            </>
          )
        ) : (
          <>
            <Ball size={26} />
            <Text variant="display-lg" tone="on-slab" className="font-display-black text-display-card leading-[27px] tracking-[0.7px]">
              {kit.brand.flexon}
              {isPlay ? (
                <Text variant="display-lg" tone="ball" className="font-display-black text-display-card leading-[27px] tracking-[0.7px]">
                  {` ${kit.brand.play}`}
                </Text>
              ) : null}
            </Text>
          </>
        )}
        {role ? (
          <Text
            variant="label"
            tone="on-slab-muted"
            className={logo ? 'ml-1 border-l-[1.5px] border-slab-line pl-2.5 text-sm' : 'pt-1 text-2xs'}
          >
            {role}
          </Text>
        ) : null}
      </PressScale>
      <View className="flex-1" />
      {role && user ? (
        <PressScale
          role="button"
          accessibilityLabel={kit.appBar.account(user.name)}
          onPress={onAccount}
          className="min-h-[44px] flex-row items-center gap-2"
        >
          <Text variant="label" tone="on-slab-muted" numberOfLines={1}>
            {user.name}
          </Text>
          <Avatar
            name={user.name}
            tone={user.tone ?? (variant === 'organiser' ? 'black' : 'green')}
            onSlab={logo}
            size="sm"
            photoUrl={user.photoUrl}
          />
        </PressScale>
      ) : null}
      {role && user && onLogout ? (
        <View className="hidden md:flex">
          <Button
            label={kit.appBar.logOut}
            variant="outline-light"
            size="sm"
            onPress={onLogout}
            testID={testID ? `${testID}-logout` : undefined}
          />
        </View>
      ) : null}
      {role ? null : (
        <>
          {isPlay ? (
            <PressScale
              role="button"
              accessibilityLabel={kit.appBar.alerts(unread)}
              onPress={onBell}
              testID={testID ? `${testID}-bell` : undefined}
              className="h-11 w-11 items-center justify-center rounded-full"
            >
              <Icon name="bell" size={22} tone={ink} />
              <View className="absolute right-1 top-[5px]">
                <Badge count={unread} />
              </View>
            </PressScale>
          ) : null}
          {user ? (
            <PressScale
              role="button"
              accessibilityLabel={kit.appBar.account(user.name)}
              onPress={onAccount}
              className="h-11 w-11 items-center justify-center rounded-full"
            >
              <Avatar name={user.name} tone={user.tone ?? 'green'} size="sm" photoUrl={user.photoUrl} />
            </PressScale>
          ) : onLogin ? (
            <>
              {onRegister ? (
                <Button
                  label={kit.appBar.register}
                  variant="primary"
                  size="sm"
                  align="center"
                  onPress={onRegister}
                  testID={testID ? `${testID}-register` : undefined}
                />
              ) : null}
              <Button
                label={kit.appBar.logIn}
                variant={light ? 'outline' : 'outline-light'}
                size="sm"
                align="center"
                onPress={onLogin}
                testID={testID ? `${testID}-login` : undefined}
              />
            </>
          ) : null}
        </>
      )}
    </View>
  );
}
