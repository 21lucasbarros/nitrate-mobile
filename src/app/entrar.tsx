import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Field } from '@/components/ui';
import { ApiError, errorMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { useDebouncedValue } from '@/lib/hooks';
import { openLegalPage, MIN_AGE } from '@/lib/legal';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  usernameSchema,
  type ForgotPasswordFormData,
  type LoginFormData,
  type RegisterFormData,
} from '@/lib/schemas';
import { checkUsernameAvailability, login, register, requestPasswordReset, resendVerification } from '@/lib/services';
import { colors } from '@/lib/theme';

type Mode = 'login' | 'register' | 'forgot';

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('login');

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-background">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 32, paddingHorizontal: 24 }}>
        <View className="flex-row items-center gap-1">
          <Text className="text-3xl font-bold uppercase tracking-tighter text-foreground">Nitrate</Text>
          <View className="mt-2 h-2 w-2 rounded-full bg-brand-orange" />
        </View>
        <Text className="mt-3 font-serif-italic text-xl text-brand-slate">O seu diário de cinema.</Text>

        <View className="mt-10 flex-row rounded-full bg-surface p-1">
          {(['login', 'register'] as const).map((m) => (
            <Pressable
              key={m}
              onPress={() => setMode(m)}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === m }}
              className={`flex-1 items-center rounded-full py-2.5 ${mode === m ? 'bg-surface-strong' : ''}`}>
              <Text className={`text-sm font-semibold ${mode === m ? 'text-foreground' : 'text-brand-slate'}`}>
                {m === 'login' ? 'Entrar' : 'Criar conta'}
              </Text>
            </Pressable>
          ))}
        </View>

        <View className="mt-8">
          {mode === 'login' && <LoginForm onForgot={() => setMode('forgot')} />}
          {mode === 'register' && <RegisterForm onGoToLogin={() => setMode('login')} />}
          {mode === 'forgot' && <ForgotForm onBack={() => setMode('login')} />}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function LoginForm({ onForgot }: { onForgot: () => void }) {
  const signIn = useAuthStore((s) => s.signIn);
  const [error, setError] = useState<string | null>(null);
  // senha certa, mas o e-mail ainda sem confirmar: o que foi digitado (e-mail ou usuário)
  const [unverified, setUnverified] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { login: '', password: '' },
  });

  const onSubmit = handleSubmit(async (data) => {
    setError(null);
    setUnverified(null);
    try {
      const response = await login({ login: data.login.trim(), password: data.password, rememberMe: true });
      await signIn(response.token);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setError('Confirme seu e-mail para entrar: abra o link que enviamos quando você criou a conta.');
        setUnverified(data.login.trim());
      } else {
        setError(errorMessage(err, 'Não foi possível entrar. Tente novamente.'));
      }
    }
  });

  return (
    <View className="gap-5">
      <FormField
        control={control}
        name="login"
        label="E-mail ou usuário"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        returnKeyType="next"
      />
      <View className="gap-2">
        <PasswordField control={control} name="password" label="Senha" autoComplete="current-password" onSubmitEditing={() => onSubmit()} />
        <Pressable onPress={onForgot} accessibilityRole="link" hitSlop={8} className="self-end">
          <Text className="text-sm font-medium text-brand-blue">Esqueci minha senha</Text>
        </Pressable>
      </View>
      {error && <ErrorBox message={error} />}
      {unverified !== null && <ResendVerification email={unverified.includes('@') ? unverified : null} />}
      <Button label="Entrar" onPress={onSubmit} loading={formState.isSubmitting} className="mt-2" />
    </View>
  );
}

/** pede o link de redefinir a senha; a troca em si acontece no Nitrate web, aberto pelo e-mail */
function ForgotForm({ onBack }: { onBack: () => void }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    try {
      await requestPasswordReset(email.trim());
      setSentTo(email.trim());
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível enviar agora. Tente novamente.'));
    }
  });

  return (
    <View className="gap-5">
      {sentTo ? (
        <Text className="text-[15px] leading-6 text-brand-slate">
          Se houver uma conta com <Text className="font-semibold text-foreground">{sentTo}</Text>, enviamos um link para criar uma
          nova senha. Ele vale por 30 minutos. Não chegou? Olhe a caixa de spam.
        </Text>
      ) : (
        <>
          <Text className="text-[15px] leading-6 text-brand-slate">
            Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha.
          </Text>
          <FormField
            control={control}
            name="email"
            label="E-mail"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            onSubmitEditing={() => onSubmit()}
          />
          {error && <ErrorBox message={error} />}
          <Button label="Enviar link" onPress={onSubmit} loading={formState.isSubmitting} />
        </>
      )}
      <Button label="Voltar para o login" variant="secondary" onPress={onBack} />
    </View>
  );
}

function RegisterForm({ onGoToLogin }: { onGoToLogin: () => void }) {
  const [error, setError] = useState<string | null>(null);
  // cadastro feito: a conta só vale depois de abrir o link enviado para este e-mail
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', username: '', email: '', password: '', confirmPassword: '', acceptTerms: false },
  });

  const username = useDebouncedValue(useWatch({ control, name: 'username' }), 400);
  const usernameValid = usernameSchema.safeParse(username).success;
  const availability = useQuery({
    queryKey: ['username-available', username],
    queryFn: () => checkUsernameAvailability(username),
    enabled: usernameValid,
    staleTime: 30_000,
  });
  const taken = usernameValid && availability.data?.available === false;

  const onSubmit = handleSubmit(async ({ confirmPassword: _, acceptTerms, ...data }) => {
    if (taken) return;
    setError(null);
    try {
      // não entra na conta: o backend manda um link de confirmação para o e-mail
      await register({ ...data, name: data.name.trim(), email: data.email.trim(), acceptedTerms: acceptTerms });
      setSentTo(data.email.trim());
    } catch (err) {
      // 409 só para o usuário: um e-mail já cadastrado recebe a mesma resposta do sucesso
      setError(
        err instanceof ApiError && err.status === 409
          ? 'Esse usuário já existe.'
          : errorMessage(err, 'Não foi possível criar a conta. Tente novamente.'),
      );
    }
  });

  if (sentTo) {
    return (
      <View className="gap-5">
        <Text className="font-serif text-2xl text-foreground">Confira seu e-mail.</Text>
        <Text className="text-[15px] leading-6 text-brand-slate">
          Enviamos para <Text className="font-semibold text-foreground">{sentTo}</Text> um link para confirmar sua conta. Abra o
          link e depois entre aqui com seu e-mail ou usuário e a senha. Não chegou? Olhe a caixa de spam ou peça de novo.
        </Text>
        <ResendVerification email={sentTo} />
        <Button label="Já confirmei, entrar" onPress={onGoToLogin} />
      </View>
    );
  }

  return (
    <View className="gap-5">
      <FormField control={control} name="name" label="Nome" autoComplete="name" textContentType="name" />
      <View className="gap-1.5">
        <FormField
          control={control}
          name="username"
          label="Usuário"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username-new"
          textContentType="username"
          placeholder="seu_usuario"
        />
        {usernameValid && availability.data && (
          <Text className={`text-sm ${taken ? 'text-brand-crimson' : 'text-brand-emerald'}`}>
            {taken ? 'Esse usuário já existe.' : 'Disponível!'}
          </Text>
        )}
      </View>
      <FormField
        control={control}
        name="email"
        label="E-mail"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <PasswordField control={control} name="password" label="Senha" autoComplete="new-password" />
      <PasswordField control={control} name="confirmPassword" label="Confirme a senha" autoComplete="new-password" onSubmitEditing={() => onSubmit()} />
      <TermsCheckbox control={control} />
      {error && <ErrorBox message={error} />}
      <Button label="Criar conta" onPress={onSubmit} loading={formState.isSubmitting} disabled={taken} className="mt-2" />
    </View>
  );
}

type FormFieldProps<T extends FieldValues> = TextInputProps & { control: Control<T>; name: Path<T>; label: string; right?: ReactNode };

function FormField<T extends FieldValues>({ control, name, label, ...props }: FormFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field
          label={label}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
          {...props}
        />
      )}
    />
  );
}

/** senha com o botão de olho para mostrar o que foi digitado */
function PasswordField<T extends FieldValues>(props: FormFieldProps<T>) {
  const [visible, setVisible] = useState(false);
  return (
    <FormField
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      textContentType="password"
      right={
        <Pressable
          onPress={() => setVisible(!visible)}
          accessibilityLabel={visible ? 'Esconder senha' : 'Mostrar senha'}
          hitSlop={8}
          className="px-4">
          <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.slate} />
        </Pressable>
      }
    />
  );
}

/** idade mínima e aceite dos Termos e da Política (obrigatório para criar a conta) */
function TermsCheckbox({ control }: { control: Control<RegisterFormData> }) {
  return (
    <Controller
      control={control}
      name="acceptTerms"
      render={({ field, fieldState }) => (
        <View className="gap-1.5">
          <View className="flex-row items-start gap-3">
            <Pressable
              onPress={() => field.onChange(!field.value)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !!field.value }}
              accessibilityLabel={`Tenho ${MIN_AGE} anos ou mais e aceito os Termos de Uso e a Política de Privacidade`}
              hitSlop={8}
              className={`mt-0.5 h-5 w-5 items-center justify-center rounded border ${field.value ? 'border-brand-orange bg-brand-orange' : 'border-brand-slate/40'}`}>
              {field.value && <Ionicons name="checkmark" size={14} color={colors.background} />}
            </Pressable>
            <Text className="flex-1 text-sm leading-5 text-brand-slate" onPress={() => field.onChange(!field.value)}>
              Tenho {MIN_AGE} anos ou mais e li e aceito os{' '}
              <Text className="font-medium text-brand-blue" onPress={() => openLegalPage('termos')}>
                Termos de Uso
              </Text>{' '}
              e a{' '}
              <Text className="font-medium text-brand-blue" onPress={() => openLegalPage('privacidade')}>
                Política de Privacidade
              </Text>
              .
            </Text>
          </View>
          {fieldState.error && <Text className="text-sm text-brand-crimson">{fieldState.error.message}</Text>}
        </View>
      )}
    />
  );
}

/**
 * "Reenviar link" da confirmação de e-mail. Sem o e-mail (dá para entrar pelo usuário), pede o endereço.
 * O backend responde 204 com ou sem conta pendente, então a mensagem é a mesma.
 */
function ResendVerification({ email }: { email: string | null }) {
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const target = (email ?? typed).trim();
  const valid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target);

  const send = async () => {
    if (!valid) return;
    setStatus('sending');
    setError(null);
    try {
      await resendVerification(target);
      setStatus('sent');
    } catch (err) {
      setStatus('idle');
      setError(
        err instanceof ApiError && err.status === 429
          ? 'Muitos pedidos em pouco tempo. Espere um pouco e tente de novo.'
          : errorMessage(err, 'Não foi possível reenviar agora. Tente novamente.'),
      );
    }
  };

  if (status === 'sent') {
    return (
      <Text className="text-[15px] leading-6 text-brand-slate">
        Se houver uma conta esperando confirmação, o link novo já está a caminho de{' '}
        <Text className="font-semibold text-foreground">{target}</Text>. Olhe também a caixa de spam.
      </Text>
    );
  }

  return (
    <View className="gap-3">
      {email === null && (
        <Field
          label="E-mail da conta"
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
      )}
      <Button
        label="Reenviar link de confirmação"
        variant="secondary"
        onPress={send}
        loading={status === 'sending'}
        disabled={!valid}
      />
      {error && <Text className="text-sm text-brand-crimson">{error}</Text>}
    </View>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <View className="rounded-xl border border-brand-crimson/30 bg-brand-crimson/10 px-4 py-3">
      <Text className="text-sm text-brand-crimson">{message}</Text>
    </View>
  );
}
