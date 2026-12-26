module.exports = function(RED) {

    function PredictionTimerNode(config) {
        RED.nodes.createNode(this,config);
        var node     = this;
        var context  = this.context();
        this.predConfig = RED.nodes.getNode( config.predConfig );
        this.cyclicTime = Number( config.cyclicTime ?? 30 ) * 1000;
        this.timCyclic  = setInterval( onCyclic, this.cyclicTime );

        /*
        node.on('input', function(msg,send,done) {
            done();
        });
        */

        function onCyclic()
        {
            const {day,time} = node.predConfig.getDayTime();
        }

        node.on('close', function() {
            clearInterval( node.timCyclic );
        });
    }

    RED.nodes.registerType( "predictionTimer", PredictionTimerNode );
}
