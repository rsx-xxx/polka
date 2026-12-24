package com.polka.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.polka.app.data.EventRsvpItem
import com.polka.app.data.NightTable

/** Crossed swords, the same mark the website uses for two-player games. */
internal val SwordsIcon: ImageVector by lazy {
    ImageVector.Builder(
        name = "Swords",
        defaultWidth = 24.dp,
        defaultHeight = 24.dp,
        viewportWidth = 24f,
        viewportHeight = 24f,
    ).apply {
        val strokes = listOf(
            listOf(14.5f to 17.5f, 3f to 6f, 3f to 3f, 6f to 3f, 17.5f to 14.5f),
            listOf(13f to 19f, 19f to 13f),
            listOf(16f to 16f, 20f to 20f),
            listOf(19f to 21f, 21f to 19f),
            listOf(14.5f to 6.5f, 18f to 3f, 21f to 3f, 21f to 6f, 17.5f to 9.5f),
            listOf(5f to 14f, 9f to 18f),
            listOf(7f to 17f, 4f to 20f),
            listOf(3f to 19f, 5f to 21f),
        )
        for (points in strokes) {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(points[0].first, points[0].second)
                points.drop(1).forEach { (x, y) -> lineTo(x, y) }
            }
        }
    }.build()
}

internal fun isDuel(maxPlayers: Int): Boolean = maxPlayers <= 2

/** "2–4P", "4P", or "Duel" for two-player games. */
internal fun playersText(min: Int, max: Int, ru: Boolean): String = when {
    isDuel(max) -> if (ru) "Дуэль" else "Duel"
    min == max -> "${min}P"
    else -> "$min–${max}P"
}

/** Player count followed by [details]; two-player games get crossed swords. */
@Composable
internal fun PlayersMeta(
    min: Int,
    max: Int,
    ru: Boolean,
    details: List<String> = emptyList(),
    style: TextStyle = MaterialTheme.typography.labelSmall,
    color: Color = MaterialTheme.colorScheme.onSurfaceVariant,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (isDuel(max)) {
            Icon(
                SwordsIcon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(12.dp),
            )
        }
        Text(
            text = (listOf(playersText(min, max, ru)) + details).joinToString(" · "),
            style = style,
            fontFamily = FontFamily.Monospace,
            color = color,
        )
    }
}

/**
 * Who is at the table. [table] is only loaded for the host, who can add friends and
 * Telegram contacts or remove people; everyone else sees the plain list.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun NightPlayers(
    rsvps: List<EventRsvpItem>,
    table: NightTable?,
    busy: Boolean,
    ru: Boolean,
    onAddCandidate: (String) -> Unit,
    onAddName: (String) -> Unit,
    onRemove: (Int) -> Unit,
    onOpenTelegram: (String) -> Unit,
) {
    var draft by remember { mutableStateOf("") }
    fun submitDraft() {
        val name = draft.trim()
        if (name.isEmpty() || busy) return
        onAddName(name)
        draft = ""
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (rsvps.isEmpty()) {
            Text(
                if (ru) "За столом пока никого" else "Nobody at the table yet",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            rsvps.forEach { r ->
                val maybe = r.status == "maybe"
                InputChip(
                    selected = false,
                    enabled = table != null && !busy,
                    onClick = { onRemove(r.id) },
                    leadingIcon = {
                        Icon(
                            if (maybe) Icons.Default.HelpOutline else Icons.Default.CheckCircle,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                            tint = MaterialTheme.colorScheme.primary,
                        )
                    },
                    trailingIcon = if (table == null) null else {
                        {
                            Icon(
                                Icons.Default.Close,
                                contentDescription = if (ru) "Убрать" else "Remove",
                                modifier = Modifier.size(16.dp),
                            )
                        }
                    },
                    label = {
                        Text(
                            r.guestName + if (maybe) (if (ru) " · может быть" else " · maybe") else "",
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                    },
                )
            }
        }

        if (table != null) {
            val seated = rsvps.map { it.guestName.lowercase() }.toSet()
            val available = table.candidates.filter { it.name.lowercase() !in seated }
            if (available.isNotEmpty()) {
                Text(
                    if (ru) "Добавить за стол" else "Add to the table",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    available.forEach { person ->
                        AssistChip(
                            enabled = !busy,
                            onClick = { onAddCandidate(person.key) },
                            leadingIcon = {
                                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            },
                            label = { Text(person.name) },
                        )
                    }
                }
            }
            table.telegramUrl?.let { url ->
                Button(onClick = { onOpenTelegram(url) }, modifier = Modifier.fillMaxWidth()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.Send,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(if (ru) "Из контактов Telegram" else "From Telegram contacts")
                    }
                }
            }
            OutlinedTextField(
                value = draft,
                onValueChange = { draft = it.take(40) },
                placeholder = { Text(if (ru) "Или впишите имя" else "Or type a name") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { submitDraft() }),
                trailingIcon = {
                    IconButton(enabled = draft.isNotBlank() && !busy, onClick = { submitDraft() }) {
                        Icon(Icons.Default.Add, contentDescription = if (ru) "Добавить" else "Add")
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            )
            Text(
                if (ru) {
                    "Список друзей и контактов видите только вы. Остальные видят лишь тех, кто за столом."
                } else {
                    "Only you see your friends and contacts here. Others only see who is at the table."
                },
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
