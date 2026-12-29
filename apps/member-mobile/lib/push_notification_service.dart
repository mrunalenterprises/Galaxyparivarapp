import 'dart:async';
import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

/// FCM bootstrap for the member app. It is intentionally best-effort:
/// missing Firebase native configuration must never block login or app use.
class PushNotificationService {
  PushNotificationService._();
  static final PushNotificationService instance = PushNotificationService._();

  StreamSubscription<String>? _tokenSubscription;
  StreamSubscription<RemoteMessage>? _openedSubscription;
  bool _initialized = false;

  Future<void> start({
    required Future<void> Function(String token, String platform) registerToken,
    void Function(String entityType, String entityId)? onNotificationTap,
  }) async {
    try {
      if (!_initialized) {
        await Firebase.initializeApp();
        _initialized = true;
      }

      final messaging = FirebaseMessaging.instance;
      await messaging.requestPermission(
        alert: true,
        badge: true,
        sound: true,
        provisional: false,
      );

      final token = await messaging.getToken();
      if (token != null && token.isNotEmpty) {
        await registerToken(token, Platform.isIOS ? 'ios' : 'android');
      }

      await _openedSubscription?.cancel();
      _openedSubscription = FirebaseMessaging.onMessageOpenedApp.listen((message) {
        final type=message.data['entityType']?.toString()??'';
        final id=message.data['entityId']?.toString()??'';
        if(type.isNotEmpty&&id.isNotEmpty) onNotificationTap?.call(type,id);
      });
      final initial=await messaging.getInitialMessage();
      if(initial!=null) {
        final type=initial.data['entityType']?.toString()??'';
        final id=initial.data['entityId']?.toString()??'';
        if(type.isNotEmpty&&id.isNotEmpty) onNotificationTap?.call(type,id);
      }

      await _tokenSubscription?.cancel();
      _tokenSubscription = messaging.onTokenRefresh.listen((nextToken) async {
        if (nextToken.isNotEmpty) {
          try {
            await registerToken(nextToken, Platform.isIOS ? 'ios' : 'android');
          } catch (_) {
            // A temporary API outage is retried on the next app login.
          }
        }
      });
    } catch (_) {
      // Firebase config is supplied per environment; keep login usable until
      // google-services.json / GoogleService-Info.plist are configured.
    }
  }

  Future<void> stop({
    Future<void> Function(String token)? unregisterToken,
  }) async {
    if (unregisterToken != null && _initialized) {
      try {
        final token = await FirebaseMessaging.instance.getToken();
        if (token != null && token.isNotEmpty) await unregisterToken(token);
      } catch (_) {
        // Logout must remain available if the API or Firebase is offline.
      }
    }
    await _tokenSubscription?.cancel();
    await _openedSubscription?.cancel();
    _tokenSubscription = null;
    _openedSubscription = null;
  }
}
