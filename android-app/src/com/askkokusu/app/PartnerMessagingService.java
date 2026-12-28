package com.askkokusu.app;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** The push is only a wake-up. Authenticated data remains on Supabase. */
public final class PartnerMessagingService extends FirebaseMessagingService {
 @Override public void onNewToken(String token) {
  DeviceNotifications.tokenRefreshed(getApplicationContext(),token);
 }
 @Override public void onMessageReceived(RemoteMessage message) {
  if ("partner-notification".equals(message.getData().get("kind"))) {
   DeviceNotifications.poll(getApplicationContext());
  }
 }
 @Override public void onDeletedMessages() {
  DeviceNotifications.poll(getApplicationContext());
 }
}
