package com.juriva.mobile;

import com.google.firebase.messaging.FirebaseMessaging;

public final class Push {
    private Push() {}
    public static void register(Juriva activity) {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(activity, task -> {
            activity.deliver(task.isSuccessful() ? "fcm:" + task.getResult() : "");
        });
    }
}
