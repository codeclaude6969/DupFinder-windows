use crate::hashing::perceptual::hamming_distance;

/// Burkhard-Keller (BK) Tree for sub-quadratic perceptual hash range queries.
pub struct BkTree {
    root: Option<BkNode>,
}

struct BkNode {
    index: usize,
    hash: u64,
    children: Vec<(u8, BkNode)>,
}

impl Default for BkTree {
    fn default() -> Self {
        Self::new()
    }
}

impl BkTree {
    pub fn new() -> Self {
        Self { root: None }
    }

    pub fn insert(&mut self, index: usize, hash: u64) {
        match &mut self.root {
            None => {
                self.root = Some(BkNode {
                    index,
                    hash,
                    children: Vec::new(),
                });
            }
            Some(node) => insert_node(node, index, hash),
        }
    }

    #[cfg(test)]
    pub fn query(&self, target: u64, max_dist: u8) -> Vec<usize> {
        let mut results = Vec::new();
        self.query_into(target, max_dist, &mut results);
        results
    }

    /// Appends all stored indices whose hash is within `max_dist` of `target` into `out`.
    pub fn query_into(&self, target: u64, max_dist: u8, out: &mut Vec<usize>) {
        if let Some(root) = &self.root {
            query_node(root, target, max_dist, out);
        }
    }
}

fn insert_node(node: &mut BkNode, index: usize, hash: u64) {
    let d = hamming_distance(node.hash, hash);
    if let Some((_, child)) = node.children.iter_mut().find(|(edge, _)| *edge == d) {
        insert_node(child, index, hash);
    } else {
        node.children.push((
            d,
            BkNode {
                index,
                hash,
                children: Vec::new(),
            },
        ));
    }
}

fn query_node(node: &BkNode, target: u64, max_dist: u8, out: &mut Vec<usize>) {
    let d = hamming_distance(node.hash, target);
    if d <= max_dist {
        out.push(node.index);
    }
    let min_edge = d.saturating_sub(max_dist);
    let max_edge = d.saturating_add(max_dist);
    for (edge, child) in &node.children {
        if *edge >= min_edge && *edge <= max_edge {
            query_node(child, target, max_dist, out);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bktree_matches_bruteforce_within_radius() {
        let hashes = [
            0x0000_0000_0000_0000u64,
            0x0000_0000_0000_000Fu64, // dist 4
            0x0000_0000_FFFF_0000u64, // dist 16
            0x0000_0000_0000_00FFu64, // dist 8
        ];
        let mut tree = BkTree::new();
        for (i, &h) in hashes.iter().enumerate() {
            tree.insert(i, h);
        }
        let mut found = tree.query(0, 8);
        found.sort();
        assert_eq!(found, vec![0, 1, 3]);

        let mut reused = Vec::with_capacity(8);
        tree.query_into(0, 8, &mut reused);
        tree.query_into(0x0000_0000_FFFF_0000u64, 0, &mut reused);
        reused.sort();
        assert_eq!(reused, vec![0, 1, 2, 3]);
    }
}
