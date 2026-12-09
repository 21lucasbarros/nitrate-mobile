import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { report } from '@/lib/services';
import { colors } from '@/lib/theme';
import type { ReportReason, ReportTarget } from '@/lib/types';

const DETAILS_MAX = 500; // igual ao ReportService

const REASONS: { id: ReportReason; label: string }[] = [
  { id: 'SPAM', label: 'Spam ou propaganda' },
  { id: 'HARASSMENT', label: 'Assédio ou bullying' },
  { id: 'HATE', label: 'Discurso de ódio' },
  { id: 'SEXUAL', label: 'Conteúdo sexual' },
  { id: 'VIOLENCE', label: 'Violência ou ameaça' },
  { id: 'SPOILER', label: 'Spoiler sem aviso' },
  { id: 'OTHER', label: 'Outro motivo' },
];

const NOUNS: Record<ReportTarget, string> = {
  USER: 'perfil',
  REVIEW: 'review',
  REVIEW_COMMENT: 'comentário',
  LIST: 'lista',
};

/** denunciar um perfil, review, comentário ou lista: o motivo e detalhes opcionais (obrigatórios em "Outro motivo") */
export default function ReportScreen() {
  const { type, target } = useLocalSearchParams<{ type: ReportTarget; target: string }>();
  const router = useRouter();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const noun = NOUNS[type] ?? 'conteúdo';
  const needsDetails = reason === 'OTHER' && !details.trim();

  const send = useMutation({
    mutationFn: () => report(type, target, reason!, details),
    onSuccess: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  });

  if (send.isSuccess) {
    return (
      <View className="flex-1 items-center bg-background px-8 pt-12">
        <Stack.Screen options={{ title: 'Denúncia enviada' }} />
        <Ionicons name="checkmark-circle" size={44} color={colors.emerald} />
        <Text className="mt-4 text-center text-lg font-semibold text-foreground">Obrigado por avisar</Text>
        <Text className="mt-2 text-center text-[15px] leading-[22px] text-brand-slate">
          A equipe do Nitrate vai revisar em até 24 horas e remover o que violar os termos de uso.
          {type === 'USER' ? ' Se não quiser mais ver este perfil, você também pode bloqueá-lo pelo menu do perfil.' : ''}
        </Text>
        <Button label="Fechar" className="mt-8 self-stretch" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{ padding: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: `Denunciar ${noun}` }} />
      <Text className="mb-4 text-sm leading-5 text-brand-slate">
        Só a equipe do Nitrate vê a denúncia; quem foi denunciado não fica sabendo quem denunciou.
      </Text>

      <View className="overflow-hidden rounded-2xl bg-surface">
        {REASONS.map((option, i) => {
          const selected = reason === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setReason(option.id);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              className={`flex-row items-center gap-3 px-4 py-3.5 active:bg-surface-strong ${i > 0 ? 'border-t border-foreground/5' : ''}`}>
              <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? colors.orange : colors.slate} />
              <Text className="flex-1 text-[15px] text-foreground">{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text className="mb-1.5 mt-6 text-xs uppercase tracking-[1.5px] text-brand-slate/70">
        Detalhes{reason === 'OTHER' ? '' : ' (opcional)'}
      </Text>
      <TextInput
        value={details}
        onChangeText={setDetails}
        placeholder="Conte o que aconteceu"
        placeholderTextColor="rgba(154,158,165,0.5)"
        selectionColor={colors.orange}
        multiline
        maxLength={DETAILS_MAX}
        className="min-h-24 rounded-xl border border-foreground/10 bg-surface px-4 py-3 text-[15px] text-foreground"
        style={{ textAlignVertical: 'top' }}
      />

      {send.isError && <Text className="mt-3 text-sm text-brand-crimson">{errorMessage(send.error)}</Text>}

      <Button
        label="Enviar denúncia"
        variant="danger"
        icon="flag-outline"
        className="mt-6"
        disabled={!reason || needsDetails}
        loading={send.isPending}
        onPress={() => send.mutate()}
      />
    </ScrollView>
  );
}
