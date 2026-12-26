# Fit the position scorer: python3 tools/evfit.py data1.jsonl data2.jsonl ...  -> prints held-out quality and writes tools/evw.json
import sys, json, numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score
X, Y, G, T = [], [], [], []
gid = 0
for fn in sys.argv[1:]:
    for l in open(fn):
        r = json.loads(l)
        for f, seat, turn in r['s']:
            X.append(f); Y.append(1 if r['w'] == seat else 0); G.append(gid); T.append(turn)
        gid += 1
X, Y, G, T = map(np.array, (X, Y, G, T))
te = (G % 5 == 0)
def fit(Xa, C):
    return LogisticRegression(C=C, max_iter=3000).fit(Xa[~te], Y[~te])
print('samples', len(Y), 'games', gid, 'win rate of mover', Y.mean().round(3))
for C in (0.3, 1, 3, 10):
    m = fit(X, C); p = m.predict_proba(X[te])[:, 1]
    print('linear C', C, 'logloss', round(log_loss(Y[te], p), 4), 'auc', round(roc_auc_score(Y[te], p), 4), 'acc', round(((p > .5) == Y[te]).mean(), 4))
print('baseline logloss', round(log_loss(Y[te], np.full(te.sum(), Y[~te].mean())), 4))
m = fit(X, 3); p = m.predict_proba(X[te])[:, 1]
for lo, hi in ((1, 10), (11, 20), (21, 30), (31, 40), (41, 99)):
    k = (T[te] >= lo) & (T[te] <= hi)
    if k.sum() > 50: print('turns', lo, hi, 'n', int(k.sum()), 'acc', round(((p[k] > .5) == Y[te][k]).mean(), 3), 'auc', round(roc_auc_score(Y[te][k], p[k]), 3))
# quadratic comparison
from sklearn.preprocessing import PolynomialFeatures
P = PolynomialFeatures(2, include_bias=False); XP = P.fit_transform(X)
mq = LogisticRegression(C=1, max_iter=3000).fit(XP[~te], Y[~te]); pq = mq.predict_proba(XP[te])[:, 1]
print('quadratic logloss', round(log_loss(Y[te], pq), 4), 'auc', round(roc_auc_score(Y[te], pq), 4))
from sklearn.ensemble import HistGradientBoostingClassifier
gb = HistGradientBoostingClassifier(max_iter=200, learning_rate=0.1).fit(X[~te], Y[~te]); pg = gb.predict_proba(X[te])[:, 1]
print('boosted logloss', round(log_loss(Y[te], pg), 4), 'auc', round(roc_auc_score(Y[te], pg), 4))
full = LogisticRegression(C=3, max_iter=3000).fit(X, Y)
json.dump({'w': [round(float(x), 4) for x in full.coef_[0]], 'b': round(float(full.intercept_[0]), 4)}, open('tools/evw.json', 'w'))
print('weights', [round(float(x), 2) for x in full.coef_[0]], round(float(full.intercept_[0]), 2))
fq = LogisticRegression(C=1, max_iter=5000).fit(XP, Y)
json.dump({'w': [round(float(x), 3) for x in fq.coef_[0]], 'b': round(float(fq.intercept_[0]), 3)}, open('tools/evq.json', 'w'))
print('quadratic weights written:', len(fq.coef_[0]))
