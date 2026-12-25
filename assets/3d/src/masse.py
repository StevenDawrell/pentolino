"""Alle Masse in mm. Herkunft: [H] Herstellerangabe, [F] aus Fotos per Kamera-Rueckrechnung
abgelesen (etwa +-3 mm), [Z] aus der Zeichnung der Anleitung, [S] geschaetzt."""
B, L, H = 246.5, 393.0, 293.0        # [H] Breite, Laenge ohne Zubehoer, Hoehe mit Messbecher
HW, YF, YR = B / 2, -L / 2, L / 2
TOPF_Y = -16.0                       # [F] Topfachse vor der Geraetemitte

# Mixbehaelter
Z_RAND = 249.0                       # [F] Oberkante Topfrand (Deckel greift darueber)
Z_NAHT = 107.5                       # [F] Uebergang Edelstahl / Kunststofffuss
R_OBEN, R_NAHT = 85.2, 70.7          # [F] Aussenradius unter dem Rand / an der Naht
R_RAND = 93.0                        # [Z] Bordrand
WAND = 1.2                           # [S]
Z_FUSS = 72.0                        # [Z] Unterkante Kunststofffuss
R_FUSS = 61.0                        # [Z]
SICKEN = (45, 135, 225, 315)         # [F] vier Sicken, Winkel um die Topfachse
SICKE_Z = (149.0, 218.0)             # [F]

# Griff
GRIFF_B = 34.0                       # [F]
# Deckel / Messbecher
Z_DECKEL_U, Z_DECKEL_O = 245.0, 260.0  # [F]
R_DECKEL = 97.0                      # [F]
R_ZUNGE = 111.0                      # [F]
R_BECHER = 28.6                      # [F]
R_LOCH = 26.8                        # [F] Deckeloeffnung
DECKEL_WINKEL = 26.0                 # [Z] Drehweg offen -> verriegelt

# Aufnahme
R_MULDE = 74.1                       # [Z]
Z_DECK = 107.0                       # [F]
Z_BODEN = 70.0                       # [S]

# Bedienfeld: Ebene z = GLAS_Z + GLAS_K * (y - GLAS_Y)
GLAS_Y, GLAS_Z, GLAS_K = -138.3, 76.6, 0.428  # [F]
GLAS_OBEN = -112.0                   # [F] hintere Kante der Glasflaeche
SPALTEN = dict(menue=-74.7, turbo=-49.7, temp=-21.3, zeit=0.0, tempo=20.5, pfeil=49.4, start=74.7)  # [F]
ZEILEN = (-138.3, -157.6, -167.6)    # [F]

# Schalter rechts hinten
SCHALTER = (97.0, 92.0)              # [F] y, z
R_SCHALTER = 18.0                    # [F]

# Fuellstand
LITER_MAX = 1.5
