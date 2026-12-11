:- use_module(library(random)).
:- use_module(library(http/json)).

move_parts(Move, From, To, Capture, San) :-
    split_string(Move, '|', '', [From, To, Capture, San]).

has_capture(Move) :-
    move_parts(Move, _From, _To, Capture, _San),
    Capture \= ''.

has_check(Move) :-
    move_parts(Move, _From, _To, _Capture, San),
    sub_string(San, _, _, _, '+').

capture_value('', 0).
capture_value(Capture, 1) :- Capture = 'p'.
capture_value(Capture, 3) :- Capture = 'n'; Capture = 'b'.
capture_value(Capture, 5) :- Capture = 'r'.
capture_value(Capture, 9) :- Capture = 'q'.
capture_value(Capture, 100) :- Capture = 'k'.

move_score(Move, Score) :-
    move_parts(Move, _From, _To, Capture, San),
    capture_value(Capture, CaptureScore),
    (sub_string(San, _, _, _, '#') -> MateScore = 1000 ; MateScore = 0),
    (sub_string(San, _, _, _, '+') -> CheckScore = 80 ; CheckScore = 0),
    Score is CaptureScore * 10 + MateScore + CheckScore.

choose_from_moves(Moves, Reply) :-
    random_member(Move, Moves),
    move_parts(Move, From, To, _Capture, _San),
    atomics_to_string([From, To], '-', Reply).

choose_move(easy, Json, Reply) :-
    atom_json_term(Json, Moves, []),
    Moves \= [],
    choose_from_moves(Moves, Reply), !.

choose_move(medium, Json, Reply) :-
    atom_json_term(Json, Moves, []),
    Moves \= [],
    (findall(Move, (member(Move, Moves), has_capture(Move)), Captures), Captures \=[]
        -> choose_from_moves(Captures, Reply)
        ; findall(Move, (member(Move, Moves), has_check(Move)), Checks), Checks \=[]
            -> choose_from_moves(Checks, Reply)
            ; choose_from_moves(Moves, Reply)), !.

choose_move(hard, Json, Reply) :-
    atom_json_term(Json, Moves, []),
    Moves \= [],
    findall(Score-Move, (member(Move, Moves), move_score(Move, Score)), Scored),
    sort(Scored, Sorted),
    reverse(Sorted, [TopScore-Move|_]),
    findall(Selected, (member(CandidateScore-Selected, Scored), CandidateScore =:= TopScore), TopMovesList),
    random_member(BestMove, TopMovesList),
    move_parts(BestMove, From, To, _Capture, _San),
    atomics_to_string([From, To], '-', Reply), !.

choose_move(_, _, none).

ask(easy, _Fen, Reply) :-
    random_member(Reply, ['RANDOM PATROL', 'IDLE SCANNER']), !.
ask(medium, Fen, Reply) :-
    (sub_atom(Fen, _, 1, 0, 'b') ->
        random_member(Reply, ['WATCHING CAPTURES', 'TACTICAL SCAN'])
    ;   Reply = 'POSITIONAL SCAN'), !.
ask(hard, _Fen, Reply) :-
    random_member(Reply, ['DEEP SEARCH', 'FORCED LINE FOUND', 'CHECKMATE ROUTINE']), !.
ask(_, _, 'UNKNOWN ROUTINE').
