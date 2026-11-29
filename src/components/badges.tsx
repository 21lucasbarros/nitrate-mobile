import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { monthYear } from '@/lib/format';
import { colors } from '@/lib/theme';
import type { Badge } from '@/lib/types';

type IconName = ComponentProps<typeof Ionicons>['name'];

const AMBER = '#FCD34D';

// espelha o BadgeType do backend (e os ícones do web); um selo novo que ainda não esteja aqui usa a medalha cinza
const STYLES: Record<string, { icon: IconName; color: string }> = {
  FUNDADOR: { icon: 'diamond', color: AMBER },
  EQUIPE: { icon: 'film', color: colors.orange },
  INVESTIDOR: { icon: 'cash', color: colors.emerald },
  APOIADOR: { icon: 'heart', color: colors.crimson },
  FAMILIA: { icon: 'home', color: colors.violet },
  INSPIRACAO: { icon: 'bulb', color: AMBER },
  COLABORADOR: { icon: 'code-slash', color: colors.blue },
  BETA_TESTER: { icon: 'flask', color: colors.teal },
  PIONEIRO: { icon: 'rocket', color: colors.orange },
  CACADOR_DE_BUGS: { icon: 'bug', color: colors.emerald },
  EMBAIXADOR: { icon: 'megaphone', color: colors.violet },
  CRITICO: { icon: 'create', color: colors.blue },
  CINEFILO: { icon: 'ticket', color: colors.crimson },
  VERIFICADO: { icon: 'checkmark-circle', color: colors.teal },
  LENDA: { icon: 'trophy', color: AMBER },
};

function styleFor(type: string) {
  return STYLES[type] ?? { icon: 'medal' as const, color: colors.slate };
}

/** ícone e nome do selo, no formato de etiqueta */
function BadgeChip({ badge }: { badge: Badge }) {
  const { icon, color } = styleFor(badge.type);
  return (
    <View
      style={{ borderColor: `${color}40`, backgroundColor: `${color}1A` }}
      className="flex-row items-center gap-1 rounded-full border py-0.5 pl-1.5 pr-2">
      <Ionicons name={icon} size={11} color={color} />
      <Text style={{ color }} className="text-[11px] font-semibold">
        {badge.label}
      </Text>
    </View>
  );
}

/** selos do topo do perfil; tocar abre a lista com a descrição e a nota de cada um */
export function ProfileBadges({ badges, name }: { badges: Badge[]; name: string }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  if (badges.length === 0) return null;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Selos: ${badges.map((b) => b.label).join(', ')}`}
        className="mt-3 flex-row flex-wrap gap-1.5">
        {badges.map((badge) => (
          <BadgeChip key={badge.type} badge={badge} />
        ))}
      </Pressable>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View className="flex-1 bg-background">
          <View className="flex-row items-center justify-between px-5 pb-2 pt-5">
            <Text className="text-lg font-semibold text-foreground">Selos de {name}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityLabel="Fechar">
              <Ionicons name="close" size={24} color={colors.slate} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, gap: 20 }}>
            {badges.map((badge) => {
              const { icon, color } = styleFor(badge.type);
              return (
                <View key={badge.type} className="flex-row gap-3.5">
                  <View
                    style={{ borderColor: `${color}40`, backgroundColor: `${color}1A` }}
                    className="h-11 w-11 items-center justify-center rounded-full border">
                    <Ionicons name={icon} size={20} color={color} />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text className="font-semibold text-foreground">{badge.label}</Text>
                    <Text className="text-sm text-brand-slate">{badge.description}</Text>
                    {badge.note && <Text className="mt-1 text-sm italic text-foreground/85">“{badge.note}”</Text>}
                    {badge.awardedAt && <Text className="mt-1 text-xs text-brand-slate/60">desde {monthYear(badge.awardedAt)}</Text>}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
