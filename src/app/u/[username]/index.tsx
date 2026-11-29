import { Stack, useLocalSearchParams } from 'expo-router';

import { ProfileView } from '@/components/profile-view';
import { useMe } from '@/lib/hooks';

export default function UserProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const me = useMe().data;
  return (
    <>
      {/* o título fica vazio sobre o fundo do perfil; o @ aparece no topo da página */}
      <Stack.Screen options={{ title: `@${username}`, headerTitle: '' }} />
      <ProfileView username={username} own={!!me && me.username.toLowerCase() === username.toLowerCase()} />
    </>
  );
}
