import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Inject } from '@nestjs/common';
import { Pool } from 'pg';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { PG_POOL } from '../database/database.constants';

@Injectable()
export class PushNotificationService {
  private ready = false;
  constructor(private readonly config: ConfigService, @Inject(PG_POOL) private readonly pool: Pool) {
    const raw = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_JSON');
    if (!raw) return;
    try {
      const credential = JSON.parse(raw);
      if (!getApps().length) initializeApp({ credential: cert(credential) });
      this.ready = true;
    } catch {
      // Keep the API and in-app notifications operational if FCM is not configured.
      this.ready = false;
    }
  }

  async register(societyId: string, userId: string, token: string, platform: 'android'|'ios') {
    await this.pool.query(
      `INSERT INTO user_push_devices(society_id,user_id,fcm_token,platform)
       VALUES($1,$2,$3,$4)
       ON CONFLICT(fcm_token) DO UPDATE SET society_id=EXCLUDED.society_id,
       user_id=EXCLUDED.user_id,platform=EXCLUDED.platform,updated_at=NOW()`,
      [societyId,userId,token,platform],
    );
    return { registered: true, pushConfigured: this.ready };
  }

  async unregister(societyId: string, userId: string, token: string) {
    await this.pool.query(
      'DELETE FROM user_push_devices WHERE society_id=$1 AND user_id=$2 AND fcm_token=$3',
      [societyId, userId, token],
    );
    return { unregistered: true };
  }

  async sendToSociety(societyId: string, title: string, body: string, entityType: string, entityId: string) {
    const r = await this.pool.query(
      'SELECT DISTINCT fcm_token FROM user_push_devices WHERE society_id=$1',
      [societyId],
    );
    await this.send(r.rows.map(x => x.fcm_token), title, body, entityType, entityId);
  }

  async sendToUser(societyId: string, userId: string, title: string, body: string, entityType: string, entityId: string) {
    const r = await this.pool.query(
      'SELECT fcm_token FROM user_push_devices WHERE society_id=$1 AND user_id=$2',
      [societyId,userId],
    );
    await this.send(r.rows.map(x => x.fcm_token), title, body, entityType, entityId);
  }

  private async send(tokens: string[], title: string, body: string, entityType: string, entityId: string) {
    if (!this.ready || tokens.length === 0) return;
    const messaging = getMessaging();
    for (let i=0;i<tokens.length;i+=500) {
      const batch = tokens.slice(i,i+500);
      try {
        const result = await messaging.sendEachForMulticast({
          tokens: batch,
          notification: { title, body },
          data: { entityType, entityId },
          android: { priority: 'high', notification: { channelId: 'galaxy_parivar_updates' } },
        });
        const invalid: string[] = [];
        result.responses.forEach((response,index) => {
          const code = response.error?.code;
          if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') invalid.push(batch[index]);
        });
        if (invalid.length) await this.pool.query('DELETE FROM user_push_devices WHERE fcm_token = ANY($1::text[])',[invalid]);
      } catch {
        // Push delivery is best-effort; a provider outage must not fail the API action.
      }
    }
  }
}
