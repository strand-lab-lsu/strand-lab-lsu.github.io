/* Our software. Each entry appears on the Code page, and in the Research panel named in "area".
   area: "simulate" or "model".   logo: "monas", "gsm2" or "".   demo: a page on this site that shows the code at work, or leave it out.
   parts: optional list of [name, what it does, link].
   To add a repository, copy one entry from { to }, and change the text between the quotes. Link only public repositories. */
window.code = [
  {
    name: "MONAS",
    logo: "monas",
    area: "simulate",
    what: "Turns microdosimetric spectra simulated in TOPAS into cell survival and RBE, using three versions of the Microdosimetric Kinetic Model and GSM².",
    language: "C++",
    license: "GPL-3.0",
    link: "https://github.com/strand-lab-lsu/MONAS",
    paper: "https://doi.org/10.1088/1361-6560/ad1d66",
    parts: [
      ["TOPAS extension", "Runs inside TOPAS, at the end of the simulation", "https://github.com/strand-lab-lsu/MONAS/tree/main/topas_extension"],
      ["Standalone", "Runs on its own, from TOPAS output or from a binned spectrum", "https://github.com/strand-lab-lsu/MONAS/tree/main/standalone"],
      ["Lookup tables", "Builds the spectrum of a mixed-energy proton field from precomputed single-energy spectra", "https://github.com/strand-lab-lsu/MONAS/tree/main/microdosimetry_with_LUTs"]
    ]
  },
  {
    name: "GSM² Julia",
    logo: "gsm2",
    area: "model",
    what: "Simulates the chain from an ion beam to a population of cells: energy deposition, DNA damage and repair with GSM², then cell cycle, division, migration and delayed death. Built for tumor spheroids, and works on any 3D arrangement of cells.",
    language: "Julia",
    license: "",
    link: "https://github.com/francescogcordoni/GSM2_Julia",
    demo: "gsm2/",
    paper: "https://arxiv.org/abs/2604.27630",
    parts: []
  }
];
