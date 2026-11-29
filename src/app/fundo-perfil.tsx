import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { Poster } from '@/components/poster';
import { Button, EmptyText, ErrorState, Loading } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import {
  COVER_HEIGHT,
  coverContentPosition,
  coverPositionOf,
  DEFAULT_COVER_POSITION,
  type CoverPosition,
} from '@/lib/cover';
import { showError } from '@/lib/dialogs';
import { meKey, useDebouncedValue, useMe } from '@/lib/hooks';
import { backdropUrl } from '@/lib/images';
import { getMovieBackdrops, searchMovies, setMyCover } from '@/lib/services';
import { colors } from '@/lib/theme';
import type { MovieSearchResult, ProfileCover, UserProfile } from '@/lib/types';

const MIN_QUERY = 2;
const MAX_RESULTS = 10;

/** Escolher o fundo do perfil: pesquisa um filme, escolhe uma das cenas dele no TMDB e o enquadramento. */
export default function CoverPickerScreen() {
  const me = useMe();
  if (me.isPending) return <Loading />;
  if (!me.data) return <ErrorState onRetry={() => me.refetch()} />;
  return <Picker user={me.data} />;
}

function Picker({ user }: { user: UserProfile }) {
  const current = user.cover ?? null;
  const router = useRouter();
  const queryClient = useQueryClient();
  // já abre nas cenas do fundo atual, com a cena marcada
  const [tmdbId, setTmdbId] = useState<number | null>(current?.tmdbId ?? null);
  const [selected, setSelected] = useState<string | null>(current?.path ?? null);
  const [position, setPosition] = useState<CoverPosition>(() => coverPositionOf(current));
  const [adjusting, setAdjusting] = useState(false);

  const save = useMutation({
    mutationFn: () => setMyCover(tmdbId!, selected!, { x: Math.round(position.x), y: Math.round(position.y) }),
    onSuccess: (profile) => {
      queryClient.setQueryData(meKey, profile);
      queryClient.invalidateQueries({ queryKey: ['profile', user.username] });
      router.back();
    },
    onError: (err) => showError('Não foi possível salvar o fundo', errorMessage(err)),
  });

  const pickMovie = (movie: MovieSearchResult) => {
    setTmdbId(movie.tmdbId);
    setSelected(null);
  };

  // a cena que já é o fundo volta com o enquadramento salvo; uma nova começa do padrão
  const pickScene = (path: string) => {
    setSelected(path);
    setPosition(path === current?.path ? coverPositionOf(current) : DEFAULT_COVER_POSITION);
  };

  const cancel = (
    <Pressable onPress={() => router.back()} hitSlop={10}>
      <Text className="text-base text-brand-slate">Cancelar</Text>
    </Pressable>
  );

  if (tmdbId === null) {
    return (
      <>
        <Stack.Screen options={{ title: 'Fundo do perfil', headerLeft: () => cancel, headerRight: undefined }} />
        <MovieSearch onPick={pickMovie} />
      </>
    );
  }

  if (adjusting && selected) {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Enquadrar',
            headerLeft: () => (
              <Pressable onPress={() => setAdjusting(false)} hitSlop={10} className="flex-row items-center gap-1">
                <Ionicons name="chevron-back" size={20} color={colors.slate} />
                <Text className="text-base text-brand-slate">Cenas</Text>
              </Pressable>
            ),
            headerRight: () =>
              save.isPending ? (
                <ActivityIndicator color={colors.orange} />
              ) : (
                <Pressable onPress={() => save.mutate()} hitSlop={10}>
                  <Text className="text-base font-semibold text-brand-orange">Salvar</Text>
                </Pressable>
              ),
          }}
        />
        <Framing path={selected} position={position} onChange={setPosition} />
      </>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Escolha a cena',
          headerLeft: () => (
            <Pressable onPress={() => setTmdbId(null)} hitSlop={10} className="flex-row items-center gap-1">
              <Ionicons name="chevron-back" size={20} color={colors.slate} />
              <Text className="text-base text-brand-slate">Filmes</Text>
            </Pressable>
          ),
          headerRight: undefined,
        }}
      />
      <Scenes tmdbId={tmdbId} selected={selected} current={current} onPick={pickScene} onNext={() => setAdjusting(true)} />
    </>
  );
}

function MovieSearch({ onPick }: { onPick: (movie: MovieSearchResult) => void }) {
  const [query, setQuery] = useState('');
  const term = useDebouncedValue(query.trim(), 300);
  const results = useQuery({
    queryKey: ['search', 'movies', term],
    queryFn: () => searchMovies(term),
    enabled: term.length >= MIN_QUERY,
  });

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag">
      <Text className="text-sm text-brand-slate">Pesquise um filme e escolha uma cena para o topo do seu perfil.</Text>
      <View className="mt-4 flex-row items-center gap-2 rounded-xl bg-surface px-3.5">
        <Ionicons name="search" size={18} color={colors.slate} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar um filme"
          placeholderTextColor="rgba(154,158,165,0.6)"
          selectionColor={colors.orange}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          className="flex-1 py-3 text-base text-foreground"
        />
      </View>

      <View className="mt-3">
        {query.trim().length < MIN_QUERY ? (
          <Text className="py-6 text-center text-sm text-brand-slate/70">Digite pelo menos {MIN_QUERY} letras.</Text>
        ) : results.isPending || term !== query.trim() ? (
          <ActivityIndicator className="py-6" color={colors.slate} />
        ) : results.isError ? (
          <EmptyText>Não foi possível buscar.</EmptyText>
        ) : results.data.length === 0 ? (
          <Text className="py-6 text-center text-sm text-brand-slate/70">Nenhum filme encontrado para “{term}”.</Text>
        ) : (
          results.data.slice(0, MAX_RESULTS).map((movie) => (
            <Pressable key={movie.tmdbId} onPress={() => onPick(movie)} className="flex-row items-center gap-3 py-2 active:opacity-70">
              <Poster title={movie.title} posterPath={movie.posterPath} width={36} size="w185" />
              <View className="min-w-0 flex-1">
                <Text className="text-[15px] text-foreground" numberOfLines={1}>
                  {movie.title}
                </Text>
                {movie.releaseYear && <Text className="text-xs text-brand-slate">{movie.releaseYear}</Text>}
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.slate} />
            </Pressable>
          ))
        )}
      </View>
    </ScrollView>
  );
}

function Scenes({
  tmdbId,
  selected,
  current,
  onPick,
  onNext,
}: {
  tmdbId: number;
  selected: string | null;
  current: ProfileCover | null;
  onPick: (path: string) => void;
  onNext: () => void;
}) {
  const { width } = useWindowDimensions();
  const scenes = useQuery({ queryKey: ['movie-backdrops', tmdbId], queryFn: () => getMovieBackdrops(tmdbId) });
  const tile = (Math.min(width, 700) - 40 - 10) / 2;

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 20, paddingBottom: 24 }}>
        {scenes.data ? (
          <View className="flex-row items-baseline gap-2">
            <Text className="flex-shrink font-serif text-xl text-foreground" numberOfLines={2}>
              {scenes.data.title}
            </Text>
            {scenes.data.year && <Text className="text-sm text-brand-slate">{scenes.data.year}</Text>}
          </View>
        ) : (
          <Text className="text-xl text-brand-slate">{current?.tmdbId === tmdbId ? current.title : 'Carregando…'}</Text>
        )}
        <Text className="mb-4 mt-1 text-sm text-brand-slate">Toque na cena que vai para o topo do perfil.</Text>

        {scenes.isError ? (
          <EmptyText>Não foi possível carregar as cenas desse filme.</EmptyText>
        ) : !scenes.data ? (
          <View className="flex-row flex-wrap gap-2.5">
            {Array.from({ length: 6 }, (_, i) => (
              <View key={i} style={{ width: tile, height: (tile * 9) / 16 }} className="rounded-lg bg-surface" />
            ))}
          </View>
        ) : scenes.data.backdrops.length === 0 ? (
          <EmptyText>Esse filme não tem cenas no TMDB. Tente outro.</EmptyText>
        ) : (
          <View className="flex-row flex-wrap gap-2.5">
            {scenes.data.backdrops.map((path) => {
              const active = selected === path;
              return (
                <Pressable
                  key={path}
                  onPress={() => onPick(path)}
                  accessibilityRole="button"
                  accessibilityLabel="Usar esta cena"
                  accessibilityState={{ selected: active }}
                  style={{ width: tile, height: (tile * 9) / 16, borderColor: active ? colors.orange : 'transparent' }}
                  className="overflow-hidden rounded-lg border-2 bg-surface">
                  <Image source={backdropUrl(path, 'w780')} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                  {active && (
                    <View className="absolute right-1.5 top-1.5 h-6 w-6 items-center justify-center rounded-full bg-brand-orange">
                      <Ionicons name="checkmark" size={15} color={colors.btnText} />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
      <View className="border-t border-foreground/10 px-5 pb-8 pt-3">
        <Button label="Usar esta cena" onPress={onNext} disabled={!selected} />
      </View>
    </View>
  );
}

function Framing({ path, position, onChange }: { path: string; position: CoverPosition; onChange: (p: CoverPosition) => void }) {
  const { width } = useWindowDimensions();
  const src = backdropUrl(path)!;
  const phoneWidth = Math.min(width, 700) - 40;
  const isDefault = position.x === DEFAULT_COVER_POSITION.x && position.y === DEFAULT_COVER_POSITION.y;

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
      <Text className="text-sm text-brand-slate">
        Arraste a cena para mostrar o que importa. No app o topo do perfil é quase quadrado e no computador é largo: confira os dois.
      </Text>

      <Label icon="phone-portrait-outline" text="Celular" />
      {/* o fundo ocupa a largura da tela com COVER_HEIGHT de altura */}
      <CropFrame src={src} position={position} onChange={onChange} width={phoneWidth} height={(phoneWidth * COVER_HEIGHT) / width} />

      <Label icon="desktop-outline" text="Computador" />
      {/* no site o fundo tem 440px de altura na largura da tela: perto de 3 por 1 */}
      <CropFrame src={src} position={position} onChange={onChange} width={phoneWidth} height={phoneWidth / 3} />

      {!isDefault && (
        <Pressable onPress={() => onChange(DEFAULT_COVER_POSITION)} hitSlop={8} className="mt-5 self-start">
          <Text className="text-sm text-brand-slate">Voltar ao padrão</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

function Label({ icon, text }: { icon: 'phone-portrait-outline' | 'desktop-outline'; text: string }) {
  return (
    <View className="mb-2 mt-6 flex-row items-center gap-1.5">
      <Ionicons name={icon} size={14} color={colors.slate} />
      <Text className="text-xs text-brand-slate">{text}</Text>
    </View>
  );
}

/**
 * Uma prévia do topo do perfil com a cena em "cover": arrastar muda o enquadramento.
 * A cena cobre a moldura e sobra para um dos lados; é só nessa sobra que dá para mover.
 */
function CropFrame({
  src,
  position,
  onChange,
  width,
  height,
}: {
  src: string;
  position: CoverPosition;
  onChange: (p: CoverPosition) => void;
  width: number;
  height: number;
}) {
  const [ratio, setRatio] = useState(16 / 9); // as cenas do TMDB quase sempre são 16:9; o onLoad confirma
  const start = useRef(position);

  // quantos pontos da cena ficam de fora da moldura, na largura e na altura
  const extraX = Math.max(width, height * ratio) - width;
  const extraY = Math.max(height, width / ratio) - height;

  const pan = usePanGesture({
    runOnJS: true,
    onActivate: () => {
      start.current = position;
    },
    onUpdate: (e) => {
      // arrastar a cena para a direita mostra mais da esquerda dela: a posição anda ao contrário do dedo
      onChange({
        x: extraX > 0 ? clampPercent(start.current.x - (e.translationX / extraX) * 100) : start.current.x,
        y: extraY > 0 ? clampPercent(start.current.y - (e.translationY / extraY) * 100) : start.current.y,
      });
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <View
        accessibilityLabel="Enquadramento: arraste para mover a cena"
        style={{ width, height }}
        className="overflow-hidden rounded-lg border border-foreground/10 bg-surface">
        <Image
          source={src}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={coverContentPosition(position)}
          onLoad={(e) => {
            if (e.source.width && e.source.height) setRatio(e.source.width / e.source.height);
          }}
        />
        {/* o perfil desbota a cena para o fundo embaixo: o pé da prévia também */}
        <LinearGradient colors={['transparent', 'rgba(20,21,23,0.7)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height / 3 }} />
      </View>
    </GestureDetector>
  );
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}
