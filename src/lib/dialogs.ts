import { ActionSheetIOS, Alert, Platform } from 'react-native';

// o Alert do react-native-web não mostra nada: na web usamos os diálogos do navegador

/** pede confirmação antes de uma ação destrutiva */
export function confirmAction(title: string, message: string | undefined, confirmLabel: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(message ? `${title}\n\n${message}` : title)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}

export function showError(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

export interface MenuAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

/** menu de ações: a folha de baixo no iOS, um alerta com as opções no Android e confirmações na web */
export function showActions(title: string | undefined, actions: MenuAction[]) {
  if (Platform.OS === 'web') {
    const chosen = actions.find((a) => window.confirm(`${a.label}?`));
    chosen?.onPress();
    return;
  }
  if (Platform.OS === 'ios') {
    const destructiveButtonIndex = actions.map((a, i) => (a.destructive ? i : -1)).filter((i) => i >= 0);
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: [...actions.map((a) => a.label), 'Cancelar'], cancelButtonIndex: actions.length, destructiveButtonIndex },
      (index) => actions[index]?.onPress(),
    );
    return;
  }
  Alert.alert(title ?? '', undefined, [
    ...actions.map((a) => ({ text: a.label, onPress: a.onPress, style: a.destructive ? ('destructive' as const) : undefined })),
    { text: 'Cancelar', style: 'cancel' as const },
  ]);
}
