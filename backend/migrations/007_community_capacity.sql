-- Communities carried over from 001 already had more members than the Celeray 1 default cap (150).
UPDATE sub_communities SET max_members = greatest(max_members, member_count + 500) WHERE max_members <= member_count;
