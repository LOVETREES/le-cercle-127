import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Body, Card, Eyebrow, Notice, OutlineButton, SiteFooter, Title } from '../components/ui';
import { clearLastError, clearWebError, readLastError, readWebError, type LastError, type WebError } from '../lib/crash';
import { DEFAULT_REMINDER, loadReminder, saveReminder, type Reminder } from '../lib/reminders';
import { track } from '../lib/analytics';
import { useSession } from '../lib/session';
import { colors, fonts, radius, space, textSize } from '../lib/theme';
import { t } from '../i18n';

const HOURS = [6, 7, 8, 9];

function confirm(title: string, message: string, action: string, destructive = true): Promise<boolean> {
  title = t(title); message = t(message); action = t(action);
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: t('Annuler'), style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]),
  );
}

export default function Compte() {
  const { user, signOut, deleteAccount, isDemo, clearLocalData, unassignedDrafts, claimLocalDrafts } = useSession();
  const [busy, setBusy] = useState(false);
  const [reminder, setReminder] = useState<Reminder>(DEFAULT_REMINDER);
  const [notice, setNotice] = useState<{ text: string; tone: 'error' | 'success' } | null>(null);
  const [lastError, setLastError] = useState<LastError | null>(null);
  const [webError, setWebError] = useState<WebError | null>(null);

  useEffect(() => {
    loadReminder().then((value) => setReminder(Platform.OS === 'web' ? { ...value, enabled: false } : value));
    readLastError().then(setLastError);
    readWebError().then(setWebError);
  }, []);

  const updateReminder = async (next: Reminder) => {
    setReminder(next);
    const ok = await saveReminder(next);
    if (!ok) {
      setReminder({ ...next, enabled: false });
      setNotice({ tone: 'error', text: 'Les notifications sont refusées. Autorise-les dans les réglages du téléphone.' });
    } else {
      setNotice(null);
      if (next.enabled !== reminder.enabled) void track('reminder.updated', { is_enabled: next.enabled });
    }
  };

  const runAccountAction = async (action: () => Promise<void>, message: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try { await action(); setNotice({ tone: 'success', text: t(message) }); }
    catch (e) { setNotice({ tone: 'error', text: e instanceof Error ? e.message : t('L’opération a échoué. Réessaie.') }); }
    finally { setBusy(false); }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.night }} contentContainerStyle={st.content}>
      {user ? (
        <View style={{ gap: space.sm }}>
          <Eyebrow>{t('Connecté·e')}</Eyebrow>
          <Title>{user.name}</Title>
          {user.email ? <Body muted>{user.email}</Body> : null}
        </View>
      ) : (
        <OutlineButton label={t('Se connecter')} onPress={() => router.replace('/connexion')} />
      )}

      <Card>
        <Eyebrow>{t('Rappel du matin')}</Eyebrow>
        <View style={st.switchRow}>
          <Body style={{ flex: 1 }}>{t('Me rappeler de noter mes rêves au réveil')}</Body>
          <Switch
            disabled={Platform.OS === 'web'}
            value={reminder.enabled}
            onValueChange={(v) => updateReminder({ ...reminder, enabled: v })}
            trackColor={{ true: colors.goldDeep, false: '#333652' }}
            thumbColor={reminder.enabled ? colors.gold : '#ccc'}
            accessibilityLabel={t('Rappel du matin')}
          />
        </View>
        {reminder.enabled && (
          <View style={st.hours}>
            {HOURS.map((h) => {
              const on = reminder.hour === h;
              return (
                <Pressable
                  key={h}
                  style={[st.hour, on && st.hourOn]}
                  onPress={() => updateReminder({ ...reminder, hour: h, minute: 30 })}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  <Text style={[st.hourText, on && { color: colors.night }]}>{h} h 30</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <Body muted style={{ fontSize: textSize.sm }}>{Platform.OS === 'web' ? t('Le rappel est disponible dans l’application iPhone et Android.') : t('Le rappel est programmé sur ton téléphone : aucune donnée n’est envoyée.')}</Body>
      </Card>

      {notice && <Notice tone={notice.tone} text={notice.text} />}
      {isDemo && <Notice text={t('Démonstration locale : exemples fictifs et données séparées. Aucun compte serveur ni envoi à l’IA.')} />}

      {user && !isDemo && unassignedDrafts.length > 0 && (
        <Card>
          <Eyebrow>{t('Brouillons locaux à associer')}</Eyebrow>
          <Body muted>
            {t('Ces brouillons ne sont associés à aucun compte. Ils restent sur cet appareil et ne seront pas envoyés sans ton accord.')}
          </Body>
          <Body muted>
            {t('Nombre de brouillons locaux :')} {unassignedDrafts.length}
          </Body>
          <OutlineButton
            disabled={busy}
            label={t('Importer ces brouillons dans mon Grimoire')}
            onPress={async () => {
              const count = unassignedDrafts.length;
              const title = count === 1 ? 'Importer ce brouillon ?' : 'Importer ces brouillons ?';
              const message = count === 1
                ? 'Ce brouillon sera associé à ton compte et envoyé au serveur.'
                : 'Ces ' + count + ' brouillons seront associés à ton compte et envoyés au serveur.';
              if (!await confirm(title, message, 'Importer', false)) return;
              await runAccountAction(claimLocalDrafts, 'Brouillons associés. La synchronisation continue en arrière-plan.');
            }}
          />
        </Card>
      )}

      {user && (
        <Card>
          <Eyebrow>{t('Mes données')}</Eyebrow>
          <OutlineButton
            label={isDemo ? t('Quitter et effacer la démo') : t('Me déconnecter')}
            disabled={busy}
            onPress={async () => {
              await runAccountAction(signOut, isDemo ? 'Démonstration effacée. Tes données personnelles sont conservées.' : 'Tu es déconnecté·e.');
            }}
          />
          <OutlineButton
            danger
            label={isDemo ? t('Effacer la démonstration') : t('Supprimer mon compte')}
            disabled={busy}
            onPress={async () => {
              const ok = await confirm(
                isDemo ? 'Effacer la démonstration ?' : 'Supprimer mon compte ?',
                isDemo ? 'Les exemples de démonstration seront effacés. Tes données personnelles ne seront pas modifiées.' : 'Cette demande supprime ton compte et tes rêves sur le serveur, puis efface les données locales et les audios de cet appareil. Les sauvegardes techniques peuvent suivre les délais de la politique de confidentialité.',
                'Supprimer',
              );
              if (!ok) return;
              await runAccountAction(deleteAccount, isDemo ? 'Démonstration effacée.' : 'Ton compte a été supprimé.');
            }}
          />
          <Body muted style={{ fontSize: textSize.sm }}>
            {t('Tu peux aussi écrire à contact@lecercle127.com pour exercer tes droits (accès, rectification, export).')}
          </Body>
        </Card>
      )}

      <Card>
        <Eyebrow>{t('Sur cet appareil')}</Eyebrow>
        <Body muted>{t('Efface les brouillons, le journal de vérification, les textes temporaires, le cache et les enregistrements locaux. Les rêves déjà synchronisés restent sur le serveur jusqu’à leur suppression depuis le Grimoire ou le compte.')}</Body>
        <OutlineButton danger disabled={busy} label={t('Effacer les données de cet appareil')} onPress={async () => {
          if (await confirm('Effacer les données locales ?', isDemo ? 'Seules les données de démonstration seront effacées.' : 'Les brouillons non synchronisés, les enregistrements vocaux, les lectures de la main et les jours de présence de cet appareil seront effacés. Les rêves et lectures enregistrés dans ton compte sont conservés.', 'Effacer')) {
            await runAccountAction(clearLocalData, 'Données locales effacées.');
          }
        }} />
        <OutlineButton label={t('Confidentialité et services utilisés')} onPress={() => router.push('/confidentialite')} />
      </Card>

      {lastError && (
        <Card>
          <Eyebrow>{t('Dernière erreur (diagnostic)')}</Eyebrow>
          <Text selectable style={st.diag}>
            {lastError.at} · {lastError.fatal ? 'fatale' : t('non fatale')}
            {'\n'}
            {lastError.message}
            {'\n'}
            {lastError.stack.split('\n').slice(0, 6).join('\n')}
          </Text>
          <OutlineButton
            label="Effacer"
            onPress={async () => {
              await clearLastError();
              setLastError(null);
            }}
          />
        </Card>
      )}

      {webError && (
        <Card>
          <Eyebrow>{t('Dernière erreur d’une page du site')}</Eyebrow>
          <Text selectable style={st.diag}>
            {webError.at} · {webError.page}
            {'\n'}
            {webError.message}
            {'\n'}
            {webError.source}
            {webError.line ? `:${webError.line}` : ''}
          </Text>
          <OutlineButton
            label="Effacer"
            onPress={async () => {
              await clearWebError();
              setWebError(null);
            }}
          />
        </Card>
      )}

      <Text style={st.version}>{t('Le Cercle 127 · version')} {Constants.expoConfig?.version ?? '1.0.1'} {t('· build')} {Constants.platform?.ios?.buildNumber ?? Constants.expoConfig?.ios?.buildNumber ?? Constants.expoConfig?.android?.versionCode ?? t('développement')}</Text>
      <SiteFooter />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  content: { padding: space.md, gap: space.lg, paddingBottom: 60 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  hours: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  hour: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: space.sm },
  hourOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  hourText: { fontFamily: fonts.bodyMedium, color: colors.text },
  diag: { fontFamily: fonts.body, fontSize: textSize.xs, lineHeight: 16, color: colors.muted },
  version: { fontFamily: fonts.body, color: colors.muted, textAlign: 'center', fontSize: 12 },
});
