use super::{parse::Record, PAGE};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum By {
    Creators,
    Items,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct View {
    pub by: By,
    pub key: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Group {
    key: String,
    title: String,
    creator: Option<String>,
    album: Option<String>,
    episode: bool,
    identified: bool,
    events: usize,
    played_ms: Option<u64>,
    completions: Option<usize>,
    completion_known: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct GroupPage {
    groups: Vec<Group>,
    total: usize,
}

fn digest(data: impl AsRef<[u8]>) -> String {
    format!("{:x}", Sha256::digest(data))
}

pub(super) fn key(row: &Record, by: By) -> Option<String> {
    match by {
        By::Creators => Some(digest(row.author.as_deref()?)),
        By::Items => {
            let item = row.listening_item.as_ref();
            if row.title.is_empty()
                || item.is_none() && row.author.as_deref() == Some(row.title.as_str())
            {
                return None;
            }
            if let Some(uri) = item.and_then(|item| item.uri.as_ref()) {
                return Some(digest(uri));
            }
            let labels = (
                &row.title,
                &row.author,
                item.and_then(|item| item.album.as_ref()),
                item.is_some_and(|item| item.episode),
            );
            Some(digest(serde_json::to_vec(&labels).ok()?))
        }
    }
}

pub(super) fn group_page(rows: &[Record], by: By, offset: usize) -> GroupPage {
    let mut groups = HashMap::<String, Group>::new();
    for row in rows {
        let Some(key) = key(row, by) else {
            continue;
        };
        let group = groups.entry(key.clone()).or_insert_with(|| {
            let item = row
                .listening_item
                .as_ref()
                .filter(|_| matches!(by, By::Items));
            let (title, creator) = match by {
                By::Creators => (row.author.clone().unwrap_or_default(), None),
                By::Items => (row.title.clone(), row.author.clone()),
            };
            Group {
                key,
                title,
                creator,
                album: item.and_then(|item| item.album.clone()),
                episode: item.is_some_and(|item| item.episode),
                identified: item.is_some_and(|item| item.uri.is_some()),
                events: 0,
                played_ms: None,
                completions: None,
                completion_known: 0,
            }
        });
        group.events += 1;
        if let Some(played) = row.played_ms {
            group.played_ms = Some(group.played_ms.unwrap_or(0).saturating_add(played));
        }
        if let Some(complete) = row.completed {
            group.completion_known += 1;
            group.completions = Some(group.completions.unwrap_or(0) + usize::from(complete));
        }
    }
    let mut groups: Vec<_> = groups.into_values().collect();
    groups.sort_by(|a, b| {
        b.played_ms
            .cmp(&a.played_ms)
            .then_with(|| b.events.cmp(&a.events))
            .then_with(|| a.title.cmp(&b.title))
            .then_with(|| a.key.cmp(&b.key))
    });
    GroupPage {
        total: groups.len(),
        groups: groups.into_iter().skip(offset).take(PAGE).collect(),
    }
}
