:- use_module(library(random)).

ask(easy, _Fen, Reply) :-
    random_member(Reply, ['RANDOM PATROL', 'IDLE SCANNER']), !.
ask(medium, Fen, Reply) :-
    (sub_atom(Fen, _, 1, 0, 'b') ->
        random_member(Reply, ['WATCHING CAPTURES', 'TACTICAL SCAN'])
    ;   Reply = 'POSITIONAL SCAN'), !.
ask(hard, _Fen, Reply) :-
    random_member(Reply, ['DEEP SEARCH', 'FORCED LINE FOUND', 'CHECKMATE ROUTINE']), !.
ask(_, _, 'UNKNOWN ROUTINE').
