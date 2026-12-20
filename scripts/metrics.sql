-- Weekly active children
select count(distinct s.student_id) from sessions s where started_at > now() - interval '7 days';

-- Sessions & minutes per child, last 7 days
select st.name, count(*) sessions, round(sum(extract(epoch from (coalesce(ended_at, started_at + interval '10 min') - started_at))/60)) minutes
from sessions se join students st on st.id = se.student_id
where se.started_at > now() - interval '7 days' group by 1 order by 3 desc;

-- Voice usage share
select round(100.0 * avg((voice_used)::int), 1) as pct_voice from messages where role = 'user';

-- Day-over-day return (children active one day who came back the next, IST)
with d as (select distinct student_id, date(started_at + interval '5.5 hours') day from sessions)
select count(*) filter (where exists (select 1 from d d2 where d2.student_id = d.student_id and d2.day = d.day + 1))::float
     / nullif(count(*), 0) as next_day_return
from d where day < date(now() + interval '5.5 hours');
