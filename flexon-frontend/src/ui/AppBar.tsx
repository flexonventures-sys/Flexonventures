import { Pressable, View } from 'react-native';

import { kit } from '@/copy/en';

import { Ball } from './art/Ball';
import { Icon } from './art/Icon';
import { Avatar, type AvatarTone } from './Avatar';
import { Button } from './Button';
import { Badge } from './Tag';
import { Text } from './Text';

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
  onAccount?: () => void;
  /** Organiser and team owner: a Log out pill beside the account, from md (phones reach it from the account). */
  onLogout?: () => void;
  testID?: string;
};

/**
 * The black top bar: the ball and FLEXON wordmark (PLAY in yellow on Play, a
 * role name for organiser and team owner), the bell with its badge, and Log in
 * or the account.
 */
export function AppBar({
  variant,
  user,
  unread = 0,
  onHome,
  onBell,
  onLogin,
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

  return (
    <View
      testID={testID}
      role="banner"
      className="h-14 flex-row items-center gap-2 bg-slab px-3 md:gap-2.5 md:px-6 lg:h-[60px] lg:px-8"
    >
      <Pressable
        role="link"
        accessibilityLabel={kit.appBar.home(brandLabel)}
        onPress={onHome}
        className="min-h-[44px] flex-row items-center gap-1.5 md:gap-2"
      >
        <Ball size={26} />
        <Text
          variant="display-lg"
          tone="on-slab"
          className="font-display-black text-[27px] leading-[27px] tracking-[0.7px]"
        >
          {kit.brand.flexon}
          {isPlay ? (
            <Text
              variant="display-lg"
              tone="ball"
              className="font-display-black text-[27px] leading-[27px] tracking-[0.7px]"
            >
              {` ${kit.brand.play}`}
            </Text>
          ) : null}
        </Text>
        {role ? (
          <Text variant="label" tone="on-slab-muted" className="pt-[5px] text-[12px]">
            {role}
          </Text>
        ) : null}
      </Pressable>
      <View className="flex-1" />
      {role ? (
        user ? (
          <Pressable
            role="button"
            accessibilityLabel={kit.appBar.account(user.name)}
            onPress={onAccount}
            className="min-h-[44px] flex-row items-center gap-2"
          >
            <Text variant="label" tone="on-slab-muted" className="text-[13px]" numberOfLines={1}>
              {user.name}
            </Text>
            <Avatar
              name={user.name}
              tone={user.tone ?? (variant === 'organiser' ? 'black' : 'green')}
              size="sm"
              photoUrl={user.photoUrl}
            />
          </Pressable>
        ) : null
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
            <Pressable
              role="button"
              accessibilityLabel={kit.appBar.alerts(unread)}
              onPress={onBell}
              testID={testID ? `${testID}-bell` : undefined}
              className="h-11 w-11 items-center justify-center rounded-full"
            >
              <Icon name="bell" size={22} tone="on-slab" />
              <View className="absolute right-1 top-[5px]">
                <Badge count={unread} />
              </View>
            </Pressable>
          ) : null}
          {user ? (
            <Pressable
              role="button"
              accessibilityLabel={kit.appBar.account(user.name)}
              onPress={onAccount}
              className="h-11 w-11 items-center justify-center rounded-full"
            >
              <Avatar name={user.name} tone={user.tone ?? 'green'} size="sm" photoUrl={user.photoUrl} />
            </Pressable>
          ) : onLogin ? (
            <Button label={kit.appBar.logIn} variant="outline-light" size="sm" align="center" onPress={onLogin} testID={testID ? `${testID}-login` : undefined} />
          ) : null}
        </>
      )}
    </View>
  );
}
