package com.polka.app.ui

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import kotlinx.coroutines.launch

internal fun langFlag(lang: String): String = if (lang == "ru") "🇷🇺" else "🇬🇧"

/** What the user is about to lose, so the dialog can say it. */
internal enum class RemovalKind { GAME, WISHLIST, EXPANSION }

internal fun removalText(kind: RemovalKind, expansions: Int, ru: Boolean): String = when (kind) {
    RemovalKind.WISHLIST -> if (ru) "Игра исчезнет из вишлиста." else "It will be gone from your wishlist."
    RemovalKind.EXPANSION ->
        if (ru) "Дополнение исчезнет с полки. Его можно будет добавить снова." else "It will be gone from your shelf. You can add it again later."
    RemovalKind.GAME -> {
        val extra = when {
            expansions == 0 -> ""
            ru -> ", дополнениями ($expansions)"
            else -> ", its expansions ($expansions)"
        }
        if (ru) {
            "Игра удалится вместе с материалами$extra и историей партий. Отменить это нельзя."
        } else {
            "The game will be deleted with its materials$extra and play history. This can't be undone."
        }
    }
}

/** Confirms a removal, runs it and shows the error in place when it fails. */
@Composable
internal fun RemoveGameDialog(
    title: String,
    kind: RemovalKind,
    expansions: Int,
    ru: Boolean,
    remove: suspend () -> Result<Unit>,
    onRemoved: () -> Unit,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(if (ru) "Удалить «$title»?" else "Delete \"$title\"?") },
        text = {
            Text(
                error ?: removalText(kind, expansions, ru),
                color = if (error != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
            )
        },
        confirmButton = {
            TextButton(
                enabled = !busy,
                onClick = {
                    scope.launch {
                        busy = true
                        remove()
                            .onSuccess { onRemoved() }
                            .onFailure { error = it.message }
                        busy = false
                    }
                },
            ) { Text(if (ru) "Удалить" else "Delete", color = MaterialTheme.colorScheme.error) }
        },
        dismissButton = {
            TextButton(enabled = !busy, onClick = onDismiss) { Text(if (ru) "Отмена" else "Cancel") }
        },
    )
}
