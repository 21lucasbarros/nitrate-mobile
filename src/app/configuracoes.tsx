import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Link, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button, ErrorState, Field, Loading, SectionHeading } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { confirmAction, showError } from '@/lib/dialogs';
import { useAuthStore } from '@/lib/auth-store';
import { API_BASE_URL, WEB_URL } from '@/lib/config';
import { openLegalPage, TMDB_NOTICE } from '@/lib/legal';
import { meKey, useDebouncedValue, useMe } from '@/lib/hooks';
import { usernameSchema } from '@/lib/schemas';
import { coverContentPosition, coverPositionOf } from '@/lib/cover';
import { backdropUrl } from '@/lib/images';
import {
  changeMyPassword,
  checkUsernameAvailability,
  deleteMyAccount,
  getBlockedUsers,
  logout,
  removeMyAvatar,
  removeMyCover,
  unblockUser,
  updateMyProfile,
  uploadMyAvatar,
} from '@/lib/services';
import { colors } from '@/lib/theme';
import type { UserProfile } from '@/lib/types';

// iguais aos limites do backend (AccountService)
const NAME_MAX = 60;
const BIO_MAX = 300;
const AVATAR_MAX_BYTES = 15 * 1024 * 1024; // igual ao web; o backend confere de novo

export default function SettingsScreen() {
  const me = useMe();
  const signOut = useAuthStore((s) => s.signOut);

  const confirmSignOut = () =>
    confirmAction('Sair da conta?', undefined, 'Sair', () => {
      // sai na hora mesmo sem rede; o token só deixa de valer no backend se o pedido chegar
      const token = useAuthStore.getState().token;
      if (token) logout(token).catch(() => {});
      signOut();
    });

  if (me.isPending) return <Loading />;
  if (!me.data) return <ErrorState onRetry={() => me.refetch()} />;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-background" keyboardVerticalOffset={90}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
        {/* key: se o perfil recarregar com outros dados, o formulário recomeça deles */}
        <ProfileForm key={`${me.data.name}|${me.data.username}|${me.data.bio}|${me.data.twitter}|${me.data.instagram}`} user={me.data} />

        <PasswordForm />

        <BlockedUsers />

        <View className="mt-12">
          <SectionHeading title="Conta" />
          <Text className="mb-4 text-sm text-brand-slate">
            Conectado como <Text className="font-semibold text-foreground">@{me.data.username}</Text>. Para exportar seus dados,
            use o Nitrate na web.
          </Text>
          <Button label="Sair" variant="danger" icon="log-out-outline" onPress={confirmSignOut} />
        </View>

        <DeleteAccount username={me.data.username} />

        <View className="mt-12">
          <SectionHeading title="Sobre" />
          {WEB_URL && (
            <View className="mb-6 flex-row gap-3">
              <Button label="Termos de Uso" variant="secondary" size="sm" onPress={() => openLegalPage('termos')} />
              <Button label="Privacidade" variant="secondary" size="sm" onPress={() => openLegalPage('privacidade')} />
            </View>
          )}
          {/* atribuição exigida pelos termos da API do TMDB */}
          <Pressable onPress={() => WebBrowser.openBrowserAsync('https://www.themoviedb.org')} accessibilityRole="link" accessibilityLabel="The Movie Database (TMDB)" className="self-start">
            <Image source={require('../../assets/images/tmdb-logo.svg')} style={{ width: 120, height: 16 }} contentFit="contain" />
          </Pressable>
          <Text className="mt-2 text-xs text-brand-slate/70">{TMDB_NOTICE}</Text>
        </View>

        <Text className="mt-12 text-center text-xs text-brand-slate/50">
          Nitrate {Constants.expoConfig?.version} · {API_BASE_URL}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ProfileForm({ user }: { user: UserProfile }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio ?? '');
  const [twitter, setTwitter] = useState(user.twitter ?? '');
  const [instagram, setInstagram] = useState(user.instagram ?? '');
  const [saved, setSaved] = useState(false);

  const usernameChanged = username !== user.username;
  // o próprio @ (mesmo com outras maiúsculas) não é consultado: para a API ele está "em uso" por você
  const sameAsMine = (value: string) => value.toLowerCase() === user.username.toLowerCase();
  const usernameError = usernameChanged ? usernameSchema.safeParse(username).error?.issues[0]?.message : undefined;
  const debouncedUsername = useDebouncedValue(username, 400);
  const availability = useQuery({
    queryKey: ['username-available', debouncedUsername],
    queryFn: () => checkUsernameAvailability(debouncedUsername),
    enabled: !sameAsMine(debouncedUsername) && usernameSchema.safeParse(debouncedUsername).success,
    staleTime: 30_000,
  });
  const taken = !sameAsMine(username) && debouncedUsername === username && availability.data?.available === false;

  const save = useMutation({
    mutationFn: () =>
      updateMyProfile({ name: name.trim(), username, bio: bio.trim(), twitter: twitter.trim(), instagram: instagram.trim() }),
    onSuccess: (profile) => {
      queryClient.setQueryData(meKey, profile);
      queryClient.invalidateQueries({ queryKey: ['profile', user.username] });
      setSaved(true);
    },
    onError: (err) => showError('Não foi possível salvar', errorMessage(err)),
  });

  const edit = (setter: (v: string) => void) => (value: string) => {
    setSaved(false);
    setter(value);
  };

  return (
    <View>
      <SectionHeading title="Perfil" />
      <View className="gap-5">
        <AvatarSetting user={user} previewName={name || user.name} />
        <CoverSetting user={user} />
        <Field label="Nome" value={name} onChangeText={edit(setName)} maxLength={NAME_MAX} autoComplete="name" />
        <View className="gap-1.5">
          <Field
            label="Usuário"
            value={username}
            onChangeText={(v) => edit(setUsername)(v.replace(/^@/, ''))}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            maxLength={20}
            error={usernameError ?? (taken ? 'Esse usuário já existe.' : undefined)}
          />
          {usernameChanged && !usernameError && !taken && (
            <Text className="text-xs text-brand-slate/70">
              Seu perfil passa a ser @{username}. Links antigos para o @ anterior deixam de funcionar.
            </Text>
          )}
        </View>
        <View className="gap-1">
          <Field
            label="Bio"
            value={bio}
            onChangeText={edit(setBio)}
            maxLength={BIO_MAX}
            multiline
            textAlignVertical="top"
            style={{ minHeight: 96 }}
            placeholder="Conte que tipo de filme você gosta"
          />
          <Text className={`self-end text-xs ${bio.length > BIO_MAX - 30 ? 'text-brand-orange' : 'text-brand-slate/60'}`}>
            {bio.length}/{BIO_MAX}
          </Text>
        </View>
        {/* aceita o @ ou o link do perfil: o backend extrai o @ */}
        <Field label="X / Twitter" value={twitter} onChangeText={edit(setTwitter)} autoCapitalize="none" autoCorrect={false} placeholder="@usuario" maxLength={55} />
        <Field label="Instagram" value={instagram} onChangeText={edit(setInstagram)} autoCapitalize="none" autoCorrect={false} placeholder="@usuario" maxLength={70} />
        <Button
          label={saved ? 'Salvo' : 'Salvar perfil'}
          icon={saved ? 'checkmark' : undefined}
          onPress={() => save.mutate()}
          loading={save.isPending}
          disabled={name.trim().length < 2 || !!usernameError || taken}
        />
      </View>
    </View>
  );
}

/** a foto é salva assim que escolhida e enquadrada, sem esperar o "Salvar perfil" */
function AvatarSetting({ user, previewName }: { user: UserProfile; previewName: string }) {
  const queryClient = useQueryClient();

  const onSaved = (profile: UserProfile) => {
    queryClient.setQueryData(meKey, profile);
    queryClient.invalidateQueries({ queryKey: ['profile', user.username] });
  };
  const upload = useMutation({
    mutationFn: uploadMyAvatar,
    onSuccess: onSaved,
    onError: (err) => showError('Não foi possível atualizar a foto', errorMessage(err, 'Tente outra imagem.')),
  });
  const remove = useMutation({
    mutationFn: removeMyAvatar,
    onSuccess: onSaved,
    onError: (err) => showError('Não foi possível remover a foto', errorMessage(err)),
  });
  const busy = upload.isPending || remove.isPending;

  // o recorte quadrado é o do sistema; o backend ainda recorta em círculo e reduz para 400px
  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      shape: 'oval',
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > AVATAR_MAX_BYTES) {
      showError('Imagem grande demais', 'Use uma de até 15 MB.');
      return;
    }
    upload.mutate({ uri: asset.uri, mimeType: asset.mimeType });
  };

  return (
    <View className="flex-row items-center gap-5">
      <View>
        <Avatar name={previewName} username={user.username} avatar={user.avatar} size="lg" />
        {busy && (
          <View className="absolute inset-0 items-center justify-center rounded-full bg-background/60">
            <ActivityIndicator color={colors.foreground} />
          </View>
        )}
      </View>
      <View className="flex-1 gap-2">
        <View className="flex-row flex-wrap items-center gap-3">
          <Button label={user.avatar ? 'Trocar foto' : 'Enviar foto'} icon="camera-outline" variant="secondary" size="sm" onPress={pick} disabled={busy} />
          {user.avatar && (
            <Pressable
              onPress={() => confirmAction('Remover a foto?', undefined, 'Remover', () => remove.mutate())}
              disabled={busy}
              hitSlop={8}
              className="flex-row items-center gap-1">
              <Ionicons name="trash-outline" size={15} color={colors.slate} />
              <Text className="text-sm text-brand-slate">Remover</Text>
            </Pressable>
          )}
        </View>
        <Text className="text-xs text-brand-slate/70">Você escolhe o enquadramento antes de salvar.</Text>
      </View>
    </View>
  );
}

/** o fundo do topo do perfil: uma cena de filme, salva assim que escolhida (como a foto) */
function CoverSetting({ user }: { user: UserProfile }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const preview = backdropUrl(user.cover?.path, 'w780');
  const remove = useMutation({
    mutationFn: removeMyCover,
    onSuccess: (profile) => {
      queryClient.setQueryData(meKey, profile);
      queryClient.invalidateQueries({ queryKey: ['profile', user.username] });
    },
    onError: (err) => showError('Não foi possível remover o fundo', errorMessage(err)),
  });

  return (
    <View className="gap-3">
      <View className="aspect-video w-full overflow-hidden rounded-xl border border-foreground/10 bg-surface">
        {preview ? (
          <Image
            source={preview}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            contentPosition={coverContentPosition(coverPositionOf(user.cover))}
            transition={150}
          />
        ) : (
          <View className="flex-1 items-center justify-center">
            <Ionicons name="image-outline" size={24} color="rgba(236,237,238,0.25)" />
          </View>
        )}
      </View>
      <View className="flex-row flex-wrap items-center gap-3">
        <Button
          label={user.cover ? 'Trocar fundo' : 'Escolher fundo'}
          icon="image-outline"
          variant="secondary"
          size="sm"
          onPress={() => router.push('/fundo-perfil')}
          disabled={remove.isPending}
        />
        {user.cover && (
          <Pressable onPress={() => remove.mutate()} disabled={remove.isPending} hitSlop={8} className="flex-row items-center gap-1">
            <Ionicons name="trash-outline" size={15} color={colors.slate} />
            <Text className="text-sm text-brand-slate">Remover</Text>
          </Pressable>
        )}
      </View>
      <Text className="text-xs text-brand-slate/70">
        {user.cover
          ? `Uma cena de ${user.cover.title}${user.cover.year ? ` (${user.cover.year})` : ''}.`
          : 'O fundo do topo do seu perfil. Sem escolher, vale a cena do seu primeiro filme favorito.'}
      </Text>
    </View>
  );
}

/** troca a senha sabendo a atual; as outras sessões caem e este aparelho recebe um token novo */
/** quem eu bloqueei; desbloquear aqui ou pelo menu do perfil */
function BlockedUsers() {
  const queryClient = useQueryClient();
  const blocked = useQuery({ queryKey: ['blocked-users'], queryFn: getBlockedUsers });
  const unblock = useMutation({
    mutationFn: (username: string) => unblockUser(username),
    onSuccess: (_data, username) => {
      queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
      queryClient.invalidateQueries({ queryKey: ['profile', username] });
    },
    onError: (err) => showError('Não foi possível desbloquear', errorMessage(err)),
  });

  return (
    <View className="mt-12">
      <SectionHeading title="Perfis bloqueados" count={blocked.data?.length || undefined} />
      <Text className="mb-2 text-sm leading-5 text-brand-slate">
        Quem você bloqueia não consegue seguir você, curtir nem comentar o que você publica, e o conteúdo dessas pessoas não
        aparece para você. Para bloquear alguém, use o menu “…” no perfil da pessoa.
      </Text>
      {blocked.isPending ? (
        <ActivityIndicator className="py-4" color={colors.slate} />
      ) : blocked.data?.length === 0 ? (
        <Text className="text-sm text-brand-slate/70">Você não bloqueou ninguém.</Text>
      ) : (
        blocked.data?.map((u) => (
          <View key={u.username} className="flex-row items-center gap-3 border-b border-foreground/5 py-3">
            <Link href={`/u/${u.username}`} asChild>
              <Pressable className="min-w-0 flex-1 flex-row items-center gap-3 active:opacity-70">
                <Avatar name={u.name} username={u.username} avatar={u.avatar} size="sm" />
                <View className="min-w-0 flex-1">
                  <Text className="text-[15px] font-medium text-foreground" numberOfLines={1}>{u.name}</Text>
                  <Text className="text-xs text-brand-slate" numberOfLines={1}>@{u.username}</Text>
                </View>
              </Pressable>
            </Link>
            <Button
              label="Desbloquear"
              variant="secondary"
              size="sm"
              loading={unblock.isPending && unblock.variables === u.username}
              onPress={() => unblock.mutate(u.username)}
            />
          </View>
        ))
      )}
    </View>
  );
}

/** exclusão da conta pelo app (exigida pela App Store): pede a senha e apaga tudo na hora */
function DeleteAccount({ username }: { username: string }) {
  const signOut = useAuthStore((s) => s.signOut);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');

  const remove = useMutation({
    mutationFn: () => deleteMyAccount(password),
    onSuccess: () => signOut(),
    onError: (err) => showError('Não foi possível excluir a conta', errorMessage(err)),
  });

  return (
    <View className="mt-12">
      <SectionHeading title="Excluir conta" />
      <Text className="mb-4 text-sm leading-5 text-brand-slate">
        Apaga sua conta e tudo ligado a ela, para sempre: diário, reviews, notas, watchlist, favoritos, listas, seguidores e
        notificações. Não dá para desfazer.
      </Text>
      {open ? (
        <View className="gap-4">
          <Field
            label={`Sua senha (@${username})`}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
          />
          <Button
            label="Excluir para sempre"
            variant="danger"
            icon="trash-outline"
            loading={remove.isPending}
            disabled={!password}
            onPress={() =>
              confirmAction('Excluir sua conta?', 'Tudo o que você registrou no Nitrate será apagado na hora.', 'Excluir', () => remove.mutate())
            }
          />
          <Button
            label="Cancelar"
            variant="ghost"
            size="sm"
            onPress={() => {
              setOpen(false);
              setPassword('');
            }}
          />
        </View>
      ) : (
        <Button label="Excluir minha conta" variant="danger" icon="trash-outline" onPress={() => setOpen(true)} />
      )}
    </View>
  );
}

function PasswordForm() {
  const signIn = useAuthStore((s) => s.signIn);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [done, setDone] = useState(false);

  const tooShort = next.length > 0 && next.length < 8; // igual ao AuthService
  const mismatch = confirmation.length > 0 && next !== confirmation;

  const change = useMutation({
    mutationFn: () => changeMyPassword(current, next),
    onSuccess: async (response) => {
      await signIn(response.token);
      setCurrent('');
      setNext('');
      setConfirmation('');
      setDone(true);
    },
    onError: (err) => showError('Não foi possível trocar a senha', errorMessage(err)),
  });

  const edit = (setter: (v: string) => void) => (value: string) => {
    setDone(false);
    setter(value);
  };

  return (
    <View className="mt-12">
      <SectionHeading title="Senha" />
      <View className="gap-5">
        <Field label="Senha atual" value={current} onChangeText={edit(setCurrent)} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" />
        <Field
          label="Nova senha"
          value={next}
          onChangeText={edit(setNext)}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          error={tooShort ? 'Use pelo menos 8 caracteres.' : undefined}
        />
        <Field
          label="Confirme a nova senha"
          value={confirmation}
          onChangeText={edit(setConfirmation)}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          error={mismatch ? 'As senhas não coincidem.' : undefined}
        />
        <Text className="text-xs text-brand-slate/70">
          Você continua conectado neste aparelho, mas as sessões nos outros são encerradas.
        </Text>
        <Button
          label={done ? 'Senha alterada' : 'Trocar senha'}
          icon={done ? 'checkmark' : undefined}
          onPress={() => change.mutate()}
          loading={change.isPending}
          disabled={!current || !next || !confirmation || tooShort || mismatch}
        />
      </View>
    </View>
  );
}
