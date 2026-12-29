use crate::hashing::perceptual::hamming_distance;

/// Burkhard-Keller (BK) Tree for sub-quadratic perceptual hash range queries.
pub struct BkTree {
    root: Option<BkNode>,
}

struct BkNode {
    indices: Vec<usize>,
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
        let Some(mut cur) = self.root.as_mut() else {
            self.root = Some(BkNode {
                indices: vec![index],
                hash,
                children: Vec::new(),
            });
            return;
        };

        loop {
            let d = hamming_distance(cur.hash, hash);
            if d == 0 {
                cur.indices.push(index);
                return;
            }
            if let Some(pos) = cur.children.iter().position(|(edge, _)| *edge == d) {
                cur = &mut cur.children[pos].1;
            } else {
                cur.children.push((
                    d,
                    BkNode {
                        indices: vec![index],
                        hash,
                        children: Vec::new(),
                    },
                ));
                return;
            }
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
        let Some(root) = &self.root else {
            return;
        };
        let mut stack = Vec::with_capacity(64);
        stack.push(root);
        while let Some(node) = stack.pop() {
            let d = hamming_distance(node.hash, target);
            if d <= max_dist {
                out.extend_from_slice(&node.indices);
            }
            let min_edge = d.saturating_sub(max_dist);
            let max_edge = d.saturating_add(max_dist);
            for (edge, child) in &node.children {
                if *edge >= min_edge && *edge <= max_edge {
                    stack.push(child);
                }
            }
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
