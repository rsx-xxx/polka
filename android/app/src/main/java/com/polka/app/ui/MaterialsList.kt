package com.polka.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.polka.app.data.CuratedMaterials
import com.polka.app.data.Material
import com.polka.app.data.MaterialKind

/** YouTube logo in brand colors; draw it with `tint = Color.Unspecified`. */
internal val YouTubeIcon: ImageVector by lazy {
    ImageVector.Builder(
        name = "YouTube",
        defaultWidth = 24.dp,
        defaultHeight = 24.dp,
        viewportWidth = 24f,
        viewportHeight = 24f,
    ).apply {
        path(fill = SolidColor(Color(0xFFFF0033))) {
            moveTo(4f, 3.8f)
            lineTo(20f, 3.8f)
            quadTo(24f, 3.8f, 24f, 7.8f)
            lineTo(24f, 16.2f)
            quadTo(24f, 20.2f, 20f, 20.2f)
            lineTo(4f, 20.2f)
            quadTo(0f, 20.2f, 0f, 16.2f)
            lineTo(0f, 7.8f)
            quadTo(0f, 3.8f, 4f, 3.8f)
            close()
        }
        path(fill = SolidColor(Color.White)) {
            moveTo(9.6f, 15.6f)
            lineTo(9.6f, 8.4f)
            lineTo(15.8f, 12f)
            close()
        }
    }.build()
}

/** Key materials of one game as prominent rows; the rest sits behind a "more" toggle. */
@Composable
internal fun MaterialsList(
    materials: CuratedMaterials,
    ru: Boolean,
    onOpen: (Material) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        materials.featured.forEach { MaterialRow(it, featured = true, ru = ru, onOpen = onOpen) }
        if (expanded) {
            materials.more.forEach { MaterialRow(it, featured = false, ru = ru, onOpen = onOpen) }
        }
        if (materials.more.isNotEmpty()) {
            TextButton(onClick = { expanded = !expanded }) {
                Text(
                    when {
                        expanded -> if (ru) "Свернуть" else "Show less"
                        ru -> "Ещё ${materials.more.size}"
                        else -> "${materials.more.size} more"
                    },
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
    }
}

@Composable
private fun MaterialRow(
    material: Material,
    featured: Boolean,
    ru: Boolean,
    onOpen: (Material) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val kindLabel = when (material.kind) {
        MaterialKind.RULEBOOK -> if (ru) "Правила" else "Rulebook"
        MaterialKind.AID -> if (ru) "Памятка" else "Player aid"
        MaterialKind.VIDEO -> if (ru) "Видео" else "Video"
        MaterialKind.ONLINE -> if (ru) "Онлайн" else "Online"
        MaterialKind.LINK -> if (ru) "Ссылка" else "Link"
    }
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = if (featured) colors.primaryContainer.copy(alpha = 0.35f) else colors.surfaceVariant,
        border = if (featured) BorderStroke(1.dp, colors.primary.copy(alpha = 0.5f)) else null,
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onOpen(material) },
    ) {
        Row(
            modifier = Modifier.padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            val isVideo = material.kind == MaterialKind.VIDEO
            Icon(
                when {
                    isVideo -> YouTubeIcon
                    material.kind == MaterialKind.ONLINE || material.kind == MaterialKind.LINK -> Icons.Default.Language
                    material.rulebook.type == "markdown" -> Icons.Default.Description
                    else -> Icons.Default.PictureAsPdf
                },
                contentDescription = if (isVideo) "YouTube" else null,
                tint = if (isVideo) Color.Unspecified else colors.primary,
                modifier = Modifier.size(20.dp),
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    material.title,
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = if (featured) FontWeight.SemiBold else FontWeight.Normal,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                val lang = material.rulebook.effectiveLanguage()
                Text(
                    "$kindLabel · ${langFlag(lang)} ${lang.uppercase()}",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.onSurfaceVariant,
                )
            }
        }
    }
}
