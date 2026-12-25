-- ATG ger id 0 för kuskar och tränare utan eget id (t.ex. danska). Då blandades många kuskar ihop.
-- Tar bort de id:na så att namnet används i stället.
update public.trav_starter set kusk_id = null where kusk_id = '0';
update public.trav_starter set tranare_id = null where tranare_id = '0';
