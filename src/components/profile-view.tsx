import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COVER_HEIGHT, coverContentPosition, coverPositionOf, type CoverPosition } from '@/lib/cover';
import { errorMessage } from '@/lib/api';
import { confirmAction, showActions, showError } from '@/lib/dialogs';
import { shortDate, toRating } from '@/lib/format';
import { meKey } from '@/lib/hooks';
import { backdropUrl } from '@/lib/images';
import {
  blockUser,
  getFavoritePeople,
  getMovieCredits,
  getProfile,
  getUserLists,
  getUserReviews,
  getUserWatchlist,
  unblockUser,
} from '@/lib/services';
import { colors } from '@/lib/theme';
import type { FavoritePeople, Movie, MovieList, MovieReview, UserProfile } from '@/lib/types';

import { Avatar } from './avatar';
import { ProfileBadges } from './badges';
import { FAVORITE_PEOPLE_LABELS, FavoritePeopleRow } from './favorite-people';
import { FollowButton } from './people';
import { Poster } from './poster';
import { ReviewCard } from './review-card';
import { StarRating } from './stars';
import { Button, EmptyText, ErrorState, Loading, SectionHeading, Segmented } from './ui';

type Tab = 'diario' | 'reviews' | 'watchlist' | 'listas' | 'favoritos';

type Row =
  | { kind: 'diary'; review: MovieReview }
  | { kind: 'review'; review: MovieReview }
  | { kind: 'posters'; key: string; movies: Movie[] }
  | { kind: 'list'; list: MovieList }
  | { kind: 'favorites'; people: FavoritePeople };

const PAGE_SIZE = 20;
const COLUMNS = 3;

interface ProfileViewProps {
  username: string;
  /** é o perfil de quem está logado */
  own: boolean;
  /** renderizado dentro de uma aba (sem cabeçalho da pilha) */
  inTab?: boolean;
}

export function ProfileView({ username, own, inTab }: ProfileViewProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('diario');
  // perfil bloqueado: o conteúdo só aparece se a pessoa escolher ver mesmo assim
  const [revealed, setRevealed] = useState(false);

  const profile = useQuery({ queryKey: ['profile', username], queryFn: () => getProfile(username) });
  const diary = useInfiniteQuery({
    queryKey: ['user-reviews', username, tab === 'reviews'],
    queryFn: ({ pageParam }) => getUserReviews(username, pageParam, PAGE_SIZE, tab === 'reviews'),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
    enabled: tab === 'diario' || tab === 'reviews',
  });
  const watchlist = useQuery({
    queryKey: ['watchlist', username],
    queryFn: () => getUserWatchlist(username),
    enabled: tab === 'watchlist',
  });
  const lists = useQuery({ queryKey: ['lists', username], queryFn: () => getUserLists(username), enabled: tab === 'listas' });
  const favoritePeople = useQuery({
    queryKey: ['favorite-people', username],
    queryFn: () => getFavoritePeople(username),
    enabled: tab === 'favoritos',
  });

  if (profile.isPending) return <Loading hint />;
  if (profile.isError) return <ErrorState message="Perfil não encontrado." onRetry={() => profile.refetch()} />;

  const user = profile.data;
  const blockedHidden = !!user.blockedByMe && !revealed;
  const posterWidth = Math.floor((Math.min(width, 700) - 40 - 12 * (COLUMNS - 1)) / COLUMNS);

  let rows: Row[] = [];
  let loading = false;
  if (blockedHidden) {
    // o aviso fica no lugar das abas (ListEmptyComponent)
  } else if (tab === 'diario' || tab === 'reviews') {
    const reviews = diary.data?.pages.flatMap((p) => p.items) ?? [];
    rows = reviews.map((review) => ({ kind: tab === 'diario' ? 'diary' : 'review', review }));
    loading = diary.isPending;
  } else if (tab === 'watchlist') {
    const movies = watchlist.data?.map((item) => item.movie) ?? [];
    for (let i = 0; i < movies.length; i += COLUMNS) {
      rows.push({ kind: 'posters', key: `w-${i}`, movies: movies.slice(i, i + COLUMNS) });
    }
    loading = watchlist.isPending;
  } else if (tab === 'listas') {
    rows = (lists.data ?? []).map((list) => ({ kind: 'list', list }));
    loading = lists.isPending;
  } else {
    rows = favoritePeople.data ? [{ kind: 'favorites', people: favoritePeople.data }] : [];
    loading = favoritePeople.isPending;
  }

  const emptyText = {
    diario: own ? 'Seu diário está vazio. Abra um filme e registre o que assistiu.' : 'Nenhum filme registrado ainda.',
    reviews: 'Nenhuma review escrita ainda.',
    watchlist: 'A watchlist está vazia.',
    listas: 'Nenhuma lista criada ainda.',
    favoritos: 'Não foi possível carregar os favoritos.',
  }[tab];

  const refresh = () => {
    profile.refetch();
    if (tab === 'diario' || tab === 'reviews') diary.refetch();
    if (tab === 'watchlist') watchlist.refetch();
    if (tab === 'listas') lists.refetch();
    if (tab === 'favoritos') favoritePeople.refetch();
  };

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) =>
        row.kind === 'posters'
          ? row.key
          : row.kind === 'list'
            ? `l-${row.list.id}`
            : row.kind === 'favorites'
              ? 'favorites'
              : `${row.kind}-${row.review.id}`
      }
      // o fundo do perfil vai até o topo da tela: os espaços da status bar e do cabeçalho ficam no ProfileHeader
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: insets.bottom + (inTab ? 96 : 48) }}
      scrollIndicatorInsets={{ top: insets.top }}
      refreshControl={
        <RefreshControl refreshing={profile.isRefetching} onRefresh={refresh} tintColor={colors.slate} progressViewOffset={insets.top} />
      }
      ListHeaderComponent={
        <View>
          <ProfileHeader user={user} own={own} inTab={inTab} />
          {!blockedHidden && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="pb-2 pt-8"
              contentContainerStyle={{ paddingHorizontal: 20 }}>
              <Segmented
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'diario', label: 'Diário' },
                  { value: 'reviews', label: 'Reviews' },
                  { value: 'watchlist', label: 'Watchlist' },
                  { value: 'listas', label: 'Listas' },
                  { value: 'favoritos', label: 'Favoritos' },
                ]}
              />
            </ScrollView>
          )}
        </View>
      }
      renderItem={({ item: row }) => {
        switch (row.kind) {
          case 'diary':
            return <DiaryRow review={row.review} />;
          case 'review':
            return (
              <View className="border-b border-foreground/5 px-5">
                <ReviewCard review={row.review} hideUser />
              </View>
            );
          case 'posters':
            return (
              <View className="flex-row gap-3 px-5 pt-3">
                {row.movies.map((m) => (
                  <Poster key={m.id} title={m.title} posterPath={m.posterPath} width={posterWidth} size="w185" href={`/filme/${m.id}`} />
                ))}
              </View>
            );
          case 'list':
            return <ListRow list={row.list} />;
          case 'favorites':
            return <FavoritesTab user={user} people={row.people} own={own} />;
        }
      }}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if ((tab === 'diario' || tab === 'reviews') && diary.hasNextPage && !diary.isFetchingNextPage) diary.fetchNextPage();
      }}
      ListEmptyComponent={
        blockedHidden ? (
          <BlockedNotice username={user.username} onReveal={() => setRevealed(true)} />
        ) : loading ? (
          <ActivityIndicator className="py-10" color={colors.slate} />
        ) : (
          <View className="px-5 py-6">
            <EmptyText>{emptyText}</EmptyText>
          </View>
        )
      }
      ListFooterComponent={diary.isFetchingNextPage ? <ActivityIndicator className="py-6" color={colors.slate} /> : undefined}
    />
  );
}

/** o "…" no perfil de outra pessoa: denunciar e bloquear (ou desbloquear) */
function ProfileMenu({ user }: { user: UserProfile }) {
  const router = useRouter();
  const block = useBlock(user.username);
  const blocked = !!user.blockedByMe;
  const firstName = user.name.split(' ')[0];

  const confirmBlock = () =>
    blocked
      ? confirmAction(`Desbloquear @${user.username}?`, `${firstName} volta a poder seguir você e interagir com o que você publica.`, 'Desbloquear', () =>
          block.mutate(false),
        )
      : confirmAction(
          `Bloquear @${user.username}?`,
          `Vocês deixam de se seguir, ${firstName} não consegue seguir você, curtir nem comentar o que você publica, e as reviews, listas e comentários de ${firstName} somem para você. ${firstName} não é avisado(a).`,
          'Bloquear',
          () => block.mutate(true),
        );

  return (
    <Pressable
      onPress={() =>
        showActions(`@${user.username}`, [
          {
            label: 'Denunciar perfil',
            onPress: () => router.push({ pathname: '/denunciar', params: { type: 'USER', target: user.username } }),
          },
          { label: blocked ? 'Desbloquear' : 'Bloquear', onPress: confirmBlock, destructive: !blocked },
        ])
      }
      hitSlop={10}
      accessibilityLabel="Mais opções"
      className="rounded-full bg-background/60 p-1.5">
      <Ionicons name="ellipsis-horizontal" size={20} color={colors.foreground} />
    </Pressable>
  );
}

/** bloquear desfaz o seguir dos dois lados: recarrega o perfil, a conta e os feeds */
function useBlock(username: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (block: boolean) => (block ? blockUser(username) : unblockUser(username)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', username] });
      queryClient.invalidateQueries({ queryKey: meKey });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
    },
    onError: (err) => showError('Não foi possível agora', errorMessage(err)),
  });
}

function BlockedNotice({ username, onReveal }: { username: string; onReveal: () => void }) {
  const unblock = useBlock(username);
  return (
    <View className="items-center px-8 py-12">
      <Ionicons name="ban-outline" size={32} color={colors.slate} />
      <Text className="mt-4 text-center text-lg font-semibold text-foreground">Você bloqueou @{username}</Text>
      <Text className="mt-2 text-center text-sm leading-5 text-brand-slate">
        As reviews, listas e comentários deste perfil não aparecem para você no Nitrate.
      </Text>
      <View className="mt-6 flex-row gap-3">
        <Button label="Ver mesmo assim" variant="secondary" size="sm" onPress={onReveal} />
        <Button label="Desbloquear" variant="ghost" size="sm" loading={unblock.isPending} onPress={() => unblock.mutate(false)} />
      </View>
    </View>
  );
}

function ProfileHeader({ user, own, inTab }: { user: UserProfile; own: boolean; inTab?: boolean }) {
  const insets = useSafeAreaInsets();
  // sem fundo escolhido, vale a cena do primeiro filme favorito
  const favorite = user.favorites[0];
  const credits = useQuery({
    queryKey: ['movie-credits', favorite?.id],
    queryFn: () => getMovieCredits(favorite!.id),
    enabled: !user.cover && !!favorite,
    staleTime: 60 * 60_000,
  });
  const cover = user.cover
    ? { src: backdropUrl(user.cover.path), title: user.cover.title, year: user.cover.year, href: `/filme/tmdb/${user.cover.tmdbId}` as const }
    : favorite && credits.data?.backdropPath
      ? { src: backdropUrl(credits.data.backdropPath), title: favorite.title, year: favorite.releaseYear, href: `/filme/${favorite.id}` as const }
      : null;
  const hasCover = !!user.cover || !!favorite;

  // o fundo vai até o topo da tela, por baixo da status bar e do cabeçalho transparente
  const top = insets.top + (inTab ? 8 : 52);
  const toolbarHeight = 32;
  const spacer = hasCover ? Math.max(16, COVER_HEIGHT - 170 - top - toolbarHeight) : 8;

  return (
    <View>
      <ProfileCoverImage src={cover?.src ?? null} position={coverPositionOf(user.cover)} />

      <View className="px-5" style={{ paddingTop: top }}>
        {/* de qual filme é a cena e, no próprio perfil, trocar o fundo e as configurações */}
        <View className="flex-row items-center justify-end gap-3" style={{ minHeight: toolbarHeight }}>
          {cover && (
            <Link href={cover.href} asChild>
              <Pressable className="min-w-0 flex-shrink" hitSlop={6}>
                <Text className="text-[11px] text-foreground/50" numberOfLines={1}>
                  {cover.title}
                  {cover.year ? ` (${cover.year})` : ''}
                </Text>
              </Pressable>
            </Link>
          )}
          {own && (
            <Link href="/fundo-perfil" asChild>
              <Pressable
                accessibilityRole="button"
                className="flex-row items-center gap-1.5 rounded-full border border-foreground/15 bg-background/60 px-3 py-1.5 active:opacity-80">
                <Ionicons name="image-outline" size={14} color={colors.foreground} />
                <Text className="text-xs font-medium text-foreground/90">{user.cover ? 'Trocar fundo' : 'Escolher fundo'}</Text>
              </Pressable>
            </Link>
          )}
          {!own && <ProfileMenu user={user} />}
          {inTab && (
            <Link href="/configuracoes" asChild>
              <Pressable hitSlop={10} accessibilityLabel="Configurações" className="rounded-full bg-background/60 p-1.5">
                <Ionicons name="settings-outline" size={20} color={colors.foreground} />
              </Pressable>
            </Link>
          )}
        </View>

        <View style={{ height: spacer }} />

        <View className="self-start rounded-full border-4 border-background">
          <Avatar name={user.name} username={user.username} avatar={user.avatar} size="xl" />
        </View>
        <Text className="mt-3 text-[28px] font-semibold tracking-tight text-foreground" numberOfLines={2}>
          {user.name}
        </Text>
        <View className="mt-1 flex-row flex-wrap items-center gap-x-2 gap-y-1">
          <Text className="text-sm text-brand-slate">@{user.username}</Text>
          {user.followsMe && (
            <View className="rounded bg-surface-strong px-1.5 py-0.5">
              <Text className="text-[11px] font-medium text-brand-slate">Segue você</Text>
            </View>
          )}
          {/* só o @ vem do banco: o domínio é fixo aqui, então o link nunca aponta para outro site */}
          {user.twitter && (
            <SocialLink icon="logo-twitter" label={`@${user.twitter} no X`} url={`https://x.com/${encodeURIComponent(user.twitter)}`} />
          )}
          {user.instagram && (
            <SocialLink
              icon="logo-instagram"
              label={`@${user.instagram} no Instagram`}
              url={`https://instagram.com/${encodeURIComponent(user.instagram)}`}
            />
          )}
        </View>
        {user.badges && <ProfileBadges badges={user.badges} name={user.name} />}
        {user.bio && <Text className="mt-3 text-[15px] leading-[22px] text-foreground/85">{user.bio}</Text>}

        <View className="mt-5 flex-row gap-2">
          {own ? (
            <Link href="/configuracoes" asChild>
              <Pressable className="flex-row items-center gap-1.5 rounded-full bg-surface-strong px-4 py-2 active:opacity-80">
                <Ionicons name="pencil" size={14} color={colors.foreground} />
                <Text className="text-sm font-medium text-foreground">Editar perfil</Text>
              </Pressable>
            </Link>
          ) : (
            user.followedByMe !== null &&
            !user.blockedByMe && (
              // key: o estado otimista do botão recomeça se o perfil recarregar com outro valor
              <FollowButton key={String(user.followedByMe)} username={user.username} following={user.followedByMe} />
            )
          )}
        </View>

        <View className="mt-5 flex-row border-y border-foreground/10 py-3">
          <Stat value={user.filmsCount} label={user.filmsCount === 1 ? 'filme' : 'filmes'} />
          {user.seriesCount !== undefined && <Stat value={user.seriesCount} label={user.seriesCount === 1 ? 'série' : 'séries'} />}
          <Link href={{ pathname: '/u/[username]/conexoes', params: { username: user.username, tipo: 'seguindo' } }} asChild>
            <Pressable className="flex-1">
              <Stat value={user.followingCount} label="seguindo" />
            </Pressable>
          </Link>
          <Link href={{ pathname: '/u/[username]/conexoes', params: { username: user.username, tipo: 'seguidores' } }} asChild>
            <Pressable className="flex-1">
              <Stat value={user.followersCount} label={user.followersCount === 1 ? 'seguidor' : 'seguidores'} />
            </Pressable>
          </Link>
        </View>

        {user.favorites.length > 0 && (
          <View className="mt-8">
            <Text className="mb-3 text-[11px] font-semibold uppercase tracking-[2px] text-brand-slate">Favoritos</Text>
            <View className="flex-row gap-2">
              {user.favorites.map((m) => (
                <View key={m.id} className="flex-1">
                  <Poster title={m.title} posterPath={m.posterPath} size="w185" href={`/filme/${m.id}`} />
                </View>
              ))}
              {/* mantém o tamanho dos pôsteres com menos de 5 favoritos */}
              {Array.from({ length: 5 - user.favorites.length }, (_, i) => (
                <View key={`empty-${i}`} className="flex-1" />
              ))}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

/** fundo do topo do perfil: a cena desbotando para o fundo, com a luz do projetor */
function ProfileCoverImage({ src, position }: { src: string | null; position: CoverPosition }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: COVER_HEIGHT }}>
      {src && (
        <Image
          source={src}
          style={[StyleSheet.absoluteFill, { opacity: 0.65 }]}
          contentFit="cover"
          contentPosition={coverContentPosition(position)}
          transition={300}
        />
      )}
      {/* sem fundo: só a luz do projetor */}
      <LinearGradient colors={['rgba(255,122,51,0.10)', 'transparent']} locations={[0, 0.6]} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={['rgba(20,21,23,0.35)', 'rgba(20,21,23,0.45)', colors.background]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

/** filmes, atores e diretores favoritos; no próprio perfil, cada bloco abre o editor */
function FavoritesTab({ user, people, own }: { user: UserProfile; people: FavoritePeople; own: boolean }) {
  const router = useRouter();
  const edit = (tipo: keyof FavoritePeople) => router.push({ pathname: '/favoritos-pessoas', params: { tipo } });

  return (
    <View className="gap-10 px-5 pt-6">
      <View>
        <SectionHeading title="Filmes favoritos" />
        {user.favorites.length > 0 ? (
          <View className="flex-row gap-2">
            {user.favorites.map((m) => (
              <View key={m.id} className="flex-1">
                <Poster title={m.title} posterPath={m.posterPath} size="w185" href={`/filme/${m.id}`} />
              </View>
            ))}
            {Array.from({ length: 5 - user.favorites.length }, (_, i) => (
              <View key={`empty-${i}`} className="flex-1" />
            ))}
          </View>
        ) : (
          <EmptyText>{own ? 'Você ainda não escolheu filmes favoritos.' : `${user.name} ainda não escolheu filmes favoritos.`}</EmptyText>
        )}
      </View>
      {(['actors', 'directors'] as const).map((kind) => (
        <View key={kind}>
          <SectionHeading
            title={FAVORITE_PEOPLE_LABELS[kind].title}
            right={
              own && people[kind].length > 0 ? (
                <Pressable onPress={() => edit(kind)} hitSlop={10}>
                  <Text className="text-sm text-brand-slate">Editar</Text>
                </Pressable>
              ) : undefined
            }
          />
          {people[kind].length > 0 || own ? (
            <FavoritePeopleRow kind={kind} people={people[kind]} own={own} onEdit={() => edit(kind)} />
          ) : (
            <EmptyText>
              {user.name} ainda não escolheu {FAVORITE_PEOPLE_LABELS[kind].plural} favoritos.
            </EmptyText>
          )}
        </View>
      ))}
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View className="flex-1 items-center">
      <Text className="text-xl font-semibold text-foreground">{value.toLocaleString('pt-BR')}</Text>
      <Text className="text-[11px] text-brand-slate" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function SocialLink({ icon, label, url }: { icon: 'logo-twitter' | 'logo-instagram'; label: string; url: string }) {
  return (
    <Pressable onPress={() => WebBrowser.openBrowserAsync(url)} hitSlop={8} accessibilityRole="link" accessibilityLabel={label} className="p-0.5">
      <Ionicons name={icon} size={16} color={colors.slate} />
    </Pressable>
  );
}

/** uma sessão do diário: data, pôster, título e nota */
function DiaryRow({ review }: { review: MovieReview }) {
  // "27 de nov. de 2026": o dia e o mês, sem os "de"
  const [day, month] = shortDate(review.watchedOn).split(' ').filter((part) => part !== 'de');
  return (
    <Link href={`/review/${review.id}`} asChild>
      <Pressable className="flex-row items-center gap-4 border-b border-foreground/5 px-5 py-3 active:bg-surface">
        <View className="w-9 items-center">
          <Text className="text-lg font-semibold text-foreground">{day}</Text>
          <Text className="text-[10px] uppercase text-brand-slate">{month?.replace('.', '')}</Text>
        </View>
        <Poster title={review.movie.title} posterPath={review.movie.posterPath} width={40} size="w185" />
        <View className="min-w-0 flex-1">
          <Text className="font-serif text-[16px] text-foreground" numberOfLines={1}>
            {review.movie.title}
          </Text>
          <View className="mt-1 flex-row items-center gap-2">
            {review.rating !== null && <StarRating rating={toRating(review.rating)} size={11} />}
            {review.liked && <Ionicons name="heart" size={11} color={colors.orange} />}
            {review.rewatch && <Ionicons name="repeat" size={12} color={colors.emerald} />}
            {review.text && <Ionicons name="reorder-three" size={14} color={colors.slate} />}
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

function ListRow({ list }: { list: MovieList }) {
  return (
    <Link href={`/lista/${list.id}`} asChild>
      <Pressable className="border-b border-foreground/5 px-5 py-4 active:bg-surface">
        <View className="flex-row">
          {list.movies.slice(0, 5).map((m, i) => (
            <View key={m.id} style={{ marginLeft: i === 0 ? 0 : -18, zIndex: 5 - i }}>
              <Poster title={m.title} posterPath={m.posterPath} width={56} size="w185" />
            </View>
          ))}
        </View>
        <View className="mt-3 flex-row items-center gap-2">
          <Text className="flex-1 font-serif text-lg text-foreground" numberOfLines={1}>
            {list.name}
          </Text>
          {!list.isPublic && <Ionicons name="lock-closed" size={13} color={colors.slate} />}
        </View>
        <Text className="text-sm text-brand-slate">
          {list.filmsCount} {list.filmsCount === 1 ? 'filme' : 'filmes'}
        </Text>
      </Pressable>
    </Link>
  );
}
