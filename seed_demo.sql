-- DEVELOPMENT ONLY. Never run on your production project.
insert into tournaments(game,mode,prize_pool,map,starts_at) values
 ('Free Fire MAX','Solo','₹5,000','Bermuda',now()+interval '3 hours'),
 ('BGMI','Squad','₹10,000','Erangel',now()+interval '5 hours'),
 ('COD Mobile','1v1','₹2,000','Nuketown',now()+interval '1 day'),
 ('Free Fire','Duo','₹3,000','Purgatory',now()+interval '1 day 2 hours');
insert into tournament_rooms select id,'ROOM'||id||'X','pass'||id from tournaments;
